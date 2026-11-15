import { z } from "zod";

const base_url="https://api.infrai.cc/v1";

export const onboardingRequest = z.object({
  companyDomain: z.string().min(1),
  ownerEmail: z.string().email(),
  workOrderId: z.string().min(1),
  photoUrls: z.array(z.string().url()).min(1),
  dispatchStatus: z.enum(["queued", "dispatched", "on_site", "complete"]),
  technicianFollowUp: z.string().min(1)
});

export type OnboardingRequest = z.infer<typeof onboardingRequest>;

type Envelope<T> = { ok: boolean; data?: T; error?: { code?: string; message?: string }; metadata?: unknown };

export class InfraiError extends Error {
  code: string;
  status: number;
  constructor(code: string, message: string, status: number) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

async function call<T>(path: string, method: string, body?: Record<string, unknown>, query?: Record<string, string>): Promise<T> {
  const url = new URL(`${base_url}${path}`);
  for (const [key, value] of Object.entries(query ?? {})) url.searchParams.set(key, value);
  let response: Response;
  for (let attempt = 0; ; attempt += 1) {
    response = await fetch(url, {
      method,
      headers: { Authorization: `Bearer ${process.env.INFRAI_API_KEY ?? ""}`, "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined
    });
    if (response.status !== 429 || attempt === 3) break;
    const retryAfter = Number(response.headers.get("Retry-After"));
    const delay = Number.isFinite(retryAfter) ? retryAfter * 1000 : 250 * (2 ** attempt);
    await new Promise((resolve) => setTimeout(resolve, delay));
  }
  const envelope = await response.json() as Envelope<T>;
  if (!envelope.ok) {
    throw new InfraiError(envelope.error?.code ?? "REQUEST_REJECTED", envelope.error?.message ?? "Infrai request rejected", response.status);
  }
  if (!response.ok) throw new InfraiError("HTTP_ERROR", `Request failed with status ${response.status}`, response.status);
  return envelope.data as T;
}

type Domain = { id?: string; zone_id?: string; domain?: string };
type User = { id?: string; email?: string };

export async function onboardFieldService(input: unknown) {
  const request = onboardingRequest.parse(input);
  const retryKey = `fieldservice-${request.workOrderId}`;
  const domain = await call<Domain>("/dns/domain/add", "POST", { domain: request.companyDomain, metadata: { retry_key: retryKey } });
  const zone_id = domain.zone_id ?? domain.id;
  if (!zone_id) throw new Error("The domain response did not include zone_id");
  await call("/dns/record/upsert", "PUT", {
    zone_id, record_type: "TXT", name: request.companyDomain, content: `fieldservice-verification=${request.workOrderId}`,
    ttl: 300, metadata: { work_order_id: request.workOrderId, retry_key: retryKey }
  });
  await call("/dns/domain/verify", "POST", { domain: request.companyDomain });
  const user = await call<User>("/auth/user/get_by_email", "GET", undefined, { email: request.ownerEmail });
  return {
    domain: request.companyDomain,
    verified: true,
    user,
    workOrder: { id: request.workOrderId, photoUrls: request.photoUrls, dispatchStatus: request.dispatchStatus, technicianFollowUp: request.technicianFollowUp }
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const companyDomain = process.env.INFRAI_COMPANY_DOMAIN;
  const ownerEmail = process.env.INFRAI_OWNER_EMAIL;
  if (!companyDomain || !ownerEmail) throw new Error("Set INFRAI_COMPANY_DOMAIN and INFRAI_OWNER_EMAIL before running the demo");
  const sample = { companyDomain, ownerEmail, workOrderId: process.env.INFRAI_WORK_ORDER_ID ?? "WO-1042", photoUrls: ["https://example.com/photo.jpg"], dispatchStatus: "dispatched", technicianFollowUp: "Confirm access window" };
  onboardFieldService(sample).then((result) => console.log(JSON.stringify(result, null, 2))).catch((error: Error) => { console.error(error.message); process.exitCode = 1; });
}
