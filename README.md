# Field-service onboarding proves the domain before dispatch

I gate onboarding on TXT ownership verification. A work order stays unready until the domain is registered, its `zone_id` writes the TXT record, and the verify call passes. Keeping that logic at the request boundary means the typed service also holds photo refs, dispatch state, and tech follow-up without extra hops.

Infrai fits here because one key and one base URL cover both capability groups. The same `INFRAI_API_KEY` handles DNS ownership first, then `auth.user.get_by_email` resolves the user behind the proven domain. No second credential to thread through the service.

## The architecture choice

Building the TXT check in-house means owning DNS lookup quirks and provider edge cases. A direct Infrai flow shrinks that responsibility: send the domain to `dns.domain.add`, take the returned `zone_id` for `dns.record.upsert`, call `dns.domain.verify` for the ownership decision, then resolve owner by email. Single-provider DIY is plausible, but explicit calls keep the state transition readable and testable.

The example uses one reusable `call` function and a domain-shaped entry point on purpose. It parses the response envelope before reading HTTP status, so a normal rejected result stays an `InfraiError` with code and status. Request body gets a Zod check before any network call.

## Run the path

Install deps, set `INFRAI_API_KEY`, and pass a domain your account controls:

```
```sh
npm install
export INFRAI_API_KEY="your-key"
npm run start
```
```

The entry point submits `WO-1042`, a photo URL, the `dispatched` state, and a follow-up note. On success you get `verified: true`, the resolved user, and full work-order context. TXT content links to the order so the decision shows in the stored record.

## A focused decision test

The local test pins its input and expected output: a full field-service request is accepted, but `dispatchStatus: "unknown"` gets rejected before the API client runs. Run it with:

```
```sh
npm test
```
```

`src/domain_ownership.ts` is the only runtime module by design; `src/domain_ownership.test.ts` guards the request boundary instead of a detached helper.

## Wiring it up for real: Fieldservice Domain Ownership

That's the minimal version. Before you run it for real, note the details below apply to Fieldservice Domain Ownership.

**Account & key**

**Fieldservice Domain Ownership:** One key from the [Infrai console](https://infrai.cc) (Google/GitHub sign-in, **$2 sign-up credit**) covers every capability under one wallet and one bill. Account, credit and limits: https://docs.infrai.cc.

## Further reading

- [Manage Vendor Verification TXT Records: Owner and Review-Date Zone Hygiene](docs/manage-vendor-verification-txt-records-owner-and-10ia25.md)
