# Virtual private server learning route

The user selected this learning route on December 5, 2026 and subsequently
reported successful DigitalOcean provisioning. Confirmed in conversation through
December 6: Toronto, Ubuntu 24.04 LTS, 1 vCPU / 2 GB RAM / 50 GB SSD, US$14.40/month
before tax including weekly backups, verified initial/admin SSH, sudo, updates,
reboot and firewall activation. These are manually reported results, not a fresh
remote inspection. That earlier checkpoint did not verify application hosting or restoration;
subsequent initial HTTPS evidence is qualified below.

**Current manual checkpoint:** use [project context](project-context.md) as the
single current task record. [Verification](verification.md) retains dated evidence
and limits so this roadmap does not duplicate a changing step number.

Selected hosted checks cover PC/phone lobby/reconnection, five two-player rounds,
a 15–13 sudden-death ending and history/clipboard/refresh, token-free browser gating,
missing/invalid API rejection, completed history after a controlled backend restart,
host firewall and external private-port rejection. One three-player round verified
voting/review order and displayed scoring. Most are reports from Daniel. Separate agent
protocol checks forced WebSocket and polling through HTTPS without game mutations.

This does not establish active-game restart recovery, a complete gameplay/network
matrix, capacity, complete monitoring coverage or full VPS disaster restoration.
The user subsequently completed a protected logical database restore drill,
encrypted PC copy/checksum verification, decryption-content verification and
disposable-target cleanup; see verification.md. This is not a full server rebuild
or enforced recurring backups. Service/resource snapshots, metrics graphs and a
controlled disk-alert email test now have user-reported evidence. Daily backups,
seven recovery points and PC retrieval are approved policy. Independent key
recovery, automatic server retention and PC sign-in/four-hour runs now have
user-reported evidence, along with freshness checks and a controlled visible warning.
Do not repeat provisioning or interrupt active rooms during later operations.

## Initial design

Use one Linux server for the static frontend, a single Node backend and local
PostgreSQL. A reverse proxy will terminate HTTPS and forward Socket.IO and history
requests. Keep database and backend ports private; expose only the required web
ports and restricted administrative access. Use a non-root application identity
and a service manager for startup, restart and logs.

Persist archives outside application release directories, for example under
`/var/lib/draw-off/archives`, with access limited to the application identity.
Keep private runtime configuration outside the checkout. Do not copy the Windows
development `.env` or database into production as an implicit deployment step.
Provision and migrate a separate production database deliberately.

The initial topology below has since been implemented according to user reports;
consult deployment.md for the installed configuration and verification limits.
Check actual versions before future setup or upgrades. The selected 2 GB / 1 vCPU
Basic server is not measured capacity. The reviewed
base price was US$12/month, with US$2.40/month weekly backups; domain, tax and
future changes are extra. Recheck actual billing rather than extrapolating
performance or treating the annual equivalent as a recorded annual expense. Resource
measurements and the build process may justify changing the size or building
artifacts elsewhere.

## Guided sequence (earlier completed steps are historical)

1. Account readiness: sign in or register with the proposed provider, secure
   account access, and review billing without creating a server.
2. Administrative access: create or select a dedicated SSH key locally, protect
   the private key with a passphrase, and register only its public key.
3. Review the exact region, Linux image, size and cost; then create the server
   after the user's concrete cost decision. Verify its identity and SSH access.
4. Establish an administrative user, updates, firewall and recovery access.
   Verify a second login before disabling any working access method.
5. Install and verify the selected Node and PostgreSQL versions. Configure a
   dedicated database role and private runtime files without exposing secrets.
6. Build and transfer a reproducible release preserving npm workspace resolution
   and generated Prisma files. Apply reviewed migrations and run preflight.
7. Install service management and the reverse proxy, then configure DNS and HTTPS.
8. Run the hosted acceptance checks in deployment.md, including both Socket.IO
   transports, two devices, a complete game and private saved history.
9. Configure off-server backups and monitoring. Practise restoration and a planned
   restart using disposable data before treating hosted history as durable.

Guide one manual step at a time and wait for its outcome. Explain the reason for
each command and verify it before moving on. Use focused quiz checkpoints after
completed units, including drawing the browser/proxy/backend/database/storage
flow, explaining permissions and practising incident reasoning.

## Operating boundaries

One server is a single point of failure. Saved history can survive process restart
through PostgreSQL and the disk spool; live rooms still cannot. Machine or disk
loss requires separate backups. A disk snapshot is not evidence of a tested
database restore. Deploy while rooms are inactive until live-room recovery exists.

No Docker or multi-server rewrite is required for the initial learning path.

Initial host setup and selected hosted application scenarios have the evidence
above; complete release acceptance remains unverified. See [deployment preparation](deployment.md)

for the existing build, smoke check, preflight and hosted verification limits.

References checked December 5, 2026:
- [DigitalOcean pricing](https://www.digitalocean.com/pricing/droplets)
- [Create a Droplet](https://docs.digitalocean.com/products/droplets/how-to/create/)
- [SSH key access](https://docs.digitalocean.com/products/droplets/how-to/add-ssh-keys/)
