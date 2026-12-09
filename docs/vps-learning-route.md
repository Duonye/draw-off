# Virtual private server learning route

The user selected this learning route on December 5, 2026 and subsequently
reported successful DigitalOcean provisioning. Confirmed in conversation through
December 6: Toronto, Ubuntu 24.04 LTS, 1 vCPU / 2 GB RAM / 50 GB SSD, US$14.40/month
before tax including weekly backups, verified initial/admin SSH, sudo, updates,
reboot and firewall activation. These are user-reported results, not a fresh
remote inspection. No production application or restoration is verified.

**Current manual checkpoint: Step 32 — choose a domain/subdomain before writing
production origins.** Steps 16–20 passed according to the user: new administrator
SSH/sudo access works, the host firewall allows only TCP 22 inbound, password/
keyboard-interactive SSH are disabled and direct root SSH was rejected. Subsequent
user reports verify Node 22.24.0/npm 10.9.9, PostgreSQL 19.0 on localhost, dedicated
role/database TCP login and the restricted Linux service account/directories.
Application migrations, runtime configuration, service/proxy, HTTPS, production
gameplay and restoration are not yet verified. Do not repeat provisioning. See
[current status](project-context.md) and [deployment](deployment.md).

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

The application topology below remains a proposal, not installed configuration. Linux distribution,
runtime installation, proxy and database versions must be checked before their
manual setup steps. The selected 2 GB / 1 vCPU Basic server is not measured capacity. The reviewed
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
Initial host setup has the user-reported evidence above; application hosting and
release acceptance remain unverified. See [deployment preparation](deployment.md)
for the existing build, smoke check, preflight and hosted verification limits.

References checked December 5, 2026:
- [DigitalOcean pricing](https://www.digitalocean.com/pricing/droplets)
- [Create a Droplet](https://docs.digitalocean.com/products/droplets/how-to/create/)
- [SSH key access](https://docs.digitalocean.com/products/droplets/how-to/add-ssh-keys/)
