import { onboardingRequest } from "./domain_ownership.ts";

const valid = { companyDomain: "service.example", ownerEmail: "owner@example.com", workOrderId: "WO-1042", photoUrls: ["https://example.com/photo.jpg"], dispatchStatus: "dispatched", technicianFollowUp: "Confirm access window" };
if (!onboardingRequest.safeParse(valid).success) throw new Error("valid field-service onboarding input was rejected");
const invalid = onboardingRequest.safeParse({ ...valid, dispatchStatus: "unknown" });
if (invalid.success) throw new Error("an unknown dispatch status was accepted");
console.log("domain ownership request decision: accepted valid input and rejected unknown dispatch status");
