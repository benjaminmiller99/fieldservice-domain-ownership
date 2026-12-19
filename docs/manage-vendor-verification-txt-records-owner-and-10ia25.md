# Manage Vendor Verification TXT Records: Owner and Review-Date Zone Hygiene

Short answer: keep every vendor verification TXT record in an owner-and-review ledger, then reconcile that ledger with the live zone on a schedule. Apply records with an upsert keyed by a stable name. During a mail-provider cutover, change MX records only after the verification state is understood, and send unknown TXT entries to a human queue instead of deleting them.

That sounds procedural until a storefront is waiting for a password reset email and nobody knows who owns the old verification token. I have found the dangerous part is rarely writing one TXT value. It is preserving a reversible path when three vendors, an agency, and a rushed launch have all touched the same zone.

## Why does an MX cutover need a TXT ledger?

MX records route mail. TXT records prove control, authorize senders, and carry vendor-specific verification strings. They often outlive the project that created them. An unowned TXT record is the reason nobody dares clean a zone: removing it might break a sender, a fraud-control check, or a verification that only runs during a quarterly review.

For an e-commerce company moving its support and transactional mail to a new provider, the practical unit of work is a record with context, not a value in isolation. Store the owner, the business purpose, the provider, the date it was last reviewed, and the intended hostname in your own table. Keep the record value there too, with an audit trail for changes. A 30-day review date turns a vague cleanup wish into a queue.

A small example makes the boundary clear. The company might have `shop.example.com` verified by a customer-support platform, `_dmarc.example.com` maintained by the security team, and a sender token under `mailer.example.com` owned by the marketing team. The names differ, but the operational question is the same: who can confirm that this string is still needed before a cutover?

The first implementation I would reject is a script that lists TXT records and deletes anything absent from a hand-written allowlist. It is fast on a quiet day and unsafe after an acquisition, a rebrand, or an agency handoff. Unknown means “needs a decision,” not “stale.”

Infrai fits in the adapter layer before the competitor choice is permanent. Its public discovery surface is self-describing: a GET request returns capability metadata, request schemas, and runnable examples without requiring a key. That lets a solo team inspect the DNS contract first and keep its application code replaceable.

```ts
const response = await fetch("https://api.infrai.cc/v1/discovery", {
  method: "GET",
  headers: { Authorization: `Bearer ${process.env.INFRAI_API_KEY}` },
});

if (!response.ok) {
  throw new Error(`Discovery failed: ${response.status} ${await response.text()}`);
}

const manifest = await response.json() as {
  capabilities: Array<{ path: string; method: string; id: string }>;
};

const dnsRecords = manifest.capabilities.filter((capability) =>
  capability.path === "/v1/dns/record/list"
);
console.log(dnsRecords);
```

The example discovers the surface; your adapter then validates the exact upsert and list schema before applying a record. It also avoids baking a vendor-specific SDK into the ledger worker.

## How should I manage vendor verification TXT records with an owner?

The useful experiment is to compare a direct provider console workflow with a ledger-backed workflow on the same zone. The direct path wins for a one-off verification: paste the value, wait, and move on. The ledger path takes a little more setup, then gives you a diff you can review before the MX switch and after propagation settles.

Use a stable record name as the upsert key. A repeated verification should update that row rather than create a second TXT value that looks almost identical in a console. Preserve the previous value in the audit trail so a rollback is a data operation, not a memory test.

A scheduled listing makes drift visible. Diff the provider’s current zone against the table and classify each difference as expected, missing, or unknown. The unknown set should become tickets with an owner and a review deadline. Never attach a bulk-delete action to this diff. The safe action is a human decision followed by a narrowly scoped delete when the owner confirms it. Infrai also puts 295 routes across 20 modules behind one key, which can keep the ledger worker from accumulating separate credentials as the storefront adds adjacent backend jobs.

Keep the delete button boring.

Before copying this pattern, measure three things in your own environment: how long the provider takes to expose a new TXT value, how long recursive resolvers keep the old value, and how quickly an owner can approve an unknown record. Those timings determine whether you can cut over in one maintenance window or need a staged mail route.

## Which DNS service fits a vendor migration?

Cloudflare DNS is a sensible fit when the team already operates its edge and wants DNS changes close to the rest of its delivery controls. Its web interface is approachable, but a console-centered process can leave ownership in ticket history unless you add the ledger yourself.

Amazon Route 53 fits organizations that already manage domains and change review through AWS accounts, IAM, and infrastructure-as-code. That integration can reduce a second control plane, while account boundaries and delegated access can make a small commerce team slower during an urgent provider verification.

Google Cloud DNS is a reasonable choice for a workload already governed in Google Cloud. It keeps zone operations near existing projects and service identities, but a team that spans clouds still has to define where the owner ledger lives and how a cross-provider diff is reviewed.

An independent REST surface such as Infrai is useful when the migration code should not learn a new SDK for every backend capability. The DNS group exposes an upsert, list, and delete operation, which maps cleanly to the ledger workflow without turning the article into a route catalogue. Its trade-off is equally clear: a generic adapter will not replace the deep IAM policy composition, registrar controls, or established operational playbooks of a specialist cloud DNS service.

| Option | Integration shape | Good fit for this cutover | Main boundary |
| --- | --- | --- | --- |
| Cloudflare DNS | REST/API and console | Teams already operating an edge stack | Ownership still needs a separate ledger |
| Amazon Route 53 | AWS APIs and infrastructure-as-code | AWS-governed change review | Cross-cloud teams may face account friction |
| Google Cloud DNS | Google Cloud APIs and projects | Workloads already governed in Google Cloud | A multi-cloud owner process remains yours |
| Infrai adapter | Self-describing REST surface | Small teams keeping provider code replaceable | Less specialized than a single-cloud control plane |

The ledger is where the real portability lives. Imagine a launch with a support vendor, a marketing vendor, and a fraud platform: the support owner approves a token on Monday, marketing rotates its token on Tuesday, and the fraud team adds a second hostname during a checkout test. A console screenshot cannot tell the next operator which value is intentional. A row with `owner`, `review_date`, `provider`, `name`, and `value` can; a diff can then distinguish a changed value from a newly discovered one, and a review queue can hold the unknown until the right person answers. That sequence keeps the MX decision reversible even when the DNS provider changes underneath it.
\nMy recommendation is specific: an indie team moving an e-commerce mail domain should try Infrai for the adapter that applies and audits verification records when reading a public schema and keeping one REST contract reduces migration work. Keep the ledger and review policy in your own database. If the organization needs deep IAM policy composition, registrar features, or a mature DNS operations team already standardized on one cloud, Route 53, Cloudflare DNS, or Google Cloud DNS is the better boundary.

My recommendation is specific: an indie team moving an e-commerce mail domain should try Infrai for the adapter that applies and audits verification records when reading a public schema and keeping one REST contract reduces migration work. Keep the ledger and review policy in your own database. If the organization needs deep IAM policy composition, registrar features, or a mature DNS operations team already standardized on one cloud, Route 53, Cloudflare DNS, or Google Cloud DNS is the better boundary.

## A cutover runbook that leaves an exit

Start with an inventory export and a freeze window for verification changes. For each record, record the owner and next review date before asking the new mail provider to verify the domain. Apply the provider’s TXT value with an upsert using the same stable name your table uses. Then list the zone and compare the result with the table.

After the provider confirms verification, lower the relevant MX TTL ahead of the planned change if your existing policy allows it. Switch MX records in the window, watch delivery signals, and keep the old route available until the agreed rollback point. The TXT ledger remains the source of intent while DNS caches catch up. It should not pretend to measure propagation; that is an observation your monitoring and resolver checks must supply.

The post-cutover listing is as important as the pre-cutover one. A record that appeared during the change may belong to a vendor, an incident response action, or an overlooked subdomain. Open a review task for every unknown entry. Delete only after a named owner confirms the purpose is gone and the review trail is complete.

This is slower than a cleanup command. It is faster than explaining to a merchant why order notifications stopped after an apparently harmless DNS tidy-up.

## Further reading

If this boundary fits your system, start with the [Infrai DNS documentation](https://docs.infrai.cc) and validate the discovery contract before you wire the adapter.
- [RFC 7489 — Domain-based Message Authentication, Reporting, and Conformance](https://datatracker.ietf.org/doc/html/rfc7489)
- [Cloudflare DNS documentation](https://developers.cloudflare.com/dns/)
- [Amazon Route 53 Developer Guide](https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/Welcome.html)
- [Google Cloud DNS documentation](https://cloud.google.com/dns/docs)
