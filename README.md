# Cottage Control

Cottage Control brings lighting, a household guide, and Chicago transit arrivals into one web app. The self-hosted app is maintained on `main`. The former hosted app is preserved on `archive/lovable-main` for reference only. The preview supports Google sign-in and direct control of compatible Tapo switches. Smart Life outlets can be enrolled one at a time for local control. Lamps awaiting enrollment remain disabled.

## Set up a fresh development checkout

Install Git, Python 3.11+, Node.js 24 and npm. Run `python3 -B bootstrap.py` from a fresh checkout of `main`. This installs locked dependencies, checks the example profile, runs simulated device and frontend tests, builds the preview and creates a private example profile if missing. It leaves existing dependencies untouched. With dependencies already installed, run `python3 -B bootstrap.py --check`.

GitHub Actions runs these checks and builds the lighting image on pushes and pull requests to `main` and `docs/open-source-prep`. It has read-only repository access and no connection to the household. Preview deployments run the checks locally before transferring files. Publishing a commit cannot deploy it to your home.

Dependabot checks npm packages, GitHub Actions and Docker base images weekly. Review proposed updates and wait for the checks to pass before merging. Python packages installed inside Dockerfiles need separate review.

## Start with the offline tests

Use Python 3.11 or newer from the repository root. These tests use simulated device routes and do not require a Supabase account, device credentials, or a running server.

```sh
python3 -B preview.py --example
python3 -B test_preview.py
python3 -B hp/lights/test_routes.py
python3 -B -m unittest discover -s hp/pilot
```

For the React and TypeScript frontend, use Node.js 24 and npm. Install the locked dependencies, check types, run the frontend tests, and build the preview with placeholder settings.

```sh
npm ci --ignore-scripts
npx --no-install tsc -p tsconfig.app.json --noEmit
npm test
VITE_SUPABASE_URL=http://localhost:8787 \
VITE_SUPABASE_PUBLISHABLE_KEY=COTTAGE_STAGE_ANON_PLACEHOLDER \
npm run build -- --mode review
```

This checks that the frontend builds. Signing in requires a separately configured backend. The placeholder cannot authenticate a user.

## Where to work

| Directory | Contents |
| --- | --- |
| `src/` | React pages, device controls, and transit views |
| `supabase/` | Database migrations and functions from the hosted app |
| `hp/review/` | Restricted views for the self-hosted preview |
| `hp/pilot/` | Preview API and authorization tests |
| `hp/lights/` and `hp/tapo/` | Lighting routes and local switch integration |
| `hp/smartlife/` | Device matching and read-only lamp checks |

## Configure a private preview

Run `python3 -B preview.py --example` to validate the fictional household offline. The example cannot deploy. Use a Git checkout. Copy `household.example.json` to `household.local.json` only if you don't already have a profile. Run `chmod 600 household.local.json`. Keep a private backup outside the repository.

| Field | What to enter |
| --- | --- |
| `host`, `interface`, `address` | SSH alias matching the server's short hostname, Linux interface name, and exact private host IPv4 address with network prefix |
| `admin` | Lowercase email for your verified Google account. Setting this alone cannot grant access. |
| `lamps`, `switches` | Names and app UUIDs from your reviewed device export. Use unique IDs and set each switch's dimmer flag. |
| `pilot`, `probe`, `test_switch` | Names of the pilot lamp, read-only lamp probe, and optional S500D test switch |
| `excluded` | Device UUIDs to omit from the review and actions. Leave those out of both lighting inventories. |
| `stops` | CTA mode, stop ID, route ID and lowercase bus direction. Use an empty direction for rail. |
| `snapshot` | Date, row counts and SHA-256 hashes of seven reviewed CSV exports. Include the count of redacted guide sections and action totals before and after exclusions. |

Run `python3 -B preview.py check` after editing. This validates the profile and renders the scripts in a temporary directory. It does not verify exports, contact devices, or change the database. Keep credentials, webhook URLs, OAuth secrets, exports and device keys outside the repository. Review all guide content manually before import.

### Deployment scope

Use a dedicated preview environment. These scripts assume macOS with zsh, a trusted SSH host key, Node.js with the locked dependencies installed, and Ubuntu with Docker Compose. The target is `~/cottage-stage`, with the `cottage-stage` Compose project and a tunnel on localhost port 8787. Review the templates first. Actions other than the offline checks can transfer files, recreate services or interact with hardware.

Run `python3 preview.py ACTION` in place of the former standalone scripts. The stages are `stage`, `google`, `admin`, `import`, `review`, `pilot`, and `lights`. The frontend builds in a temporary directory using the selected profile. The initial import requires a fresh database, the expected seed schema, and seven semicolon-delimited CSVs in Downloads named `TABLE-export-YYYY-MM-DD_*.csv`.

The lighting path expects verified Tapo switches and on/off lamps. The pilot configures transit only. Lights use local control exclusively. Use `tapo` for switch discovery before enabling lights. Other discovery actions are `smartlife`, `smartlife match`, and `smartlife floor`. The last reads the configured probe lamp. The optional `tapo test-switch` can physically toggle the configured switch after confirmation.

For an older installation, run `ssh -T ALIAS python3 -I -B - HOST --check < retire_webhooks.py` from the checkout. Use the trusted SSH alias and the server short hostname. Replace `--check` with `--apply` to remove obsolete URLs from the two preview configuration files. Existing bind mounts may retain the previous files until container recreation. Revoke the provider key first. The script leaves backups, production files and running services alone.

This preview still depends on the existing Cottage Control export format. Historical migrations and the hosted help function include room defaults. Invitations use the current browser origin, so send them only from a host recipients can reach. Native builds use `COTTAGE_APP_ID` and `COTTAGE_APP_NAME`. Set the original bundle ID before updating an existing native app.

The optional Mac relay now accepts explicit arguments with `zsh sync-source-hp.zsh HOST USER OWNER REPO BRANCH`. It handles one clean HTTPS mirror at a time. Use Git directly on the server for SSH-based development checkouts.

For a lighting change, include a simulated success case and a denied or failed command. Describe which checks you ran and whether any physical hardware was involved. Omit real addresses, account details, device identifiers, and access codes from reports and screenshots.

## Migrate outlets without automatic cloud retries

1. Use `python3 preview.py smartlife match` to match all lamp UUIDs to Virtual IDs if not already done. Make sure all devices are on the configured private network. Only use an authorized local key for your own plug. Keep keys out of chat, Git, and shell arguments.
2. Optionally run `python3 preview.py smartlife floor` for a read-only status check. This does not store a key.
3. Run `python3 preview.py smartlife enroll`. Choose one lamp. Press Enter for discovery or enter the plug’s current LAN IPv4 address after matching its MAC address in your router. Direct mode skips broadcast discovery and uses the saved Virtual ID and protocol for local reads. Enter the local key at the hidden prompt. Toggle it yourself, then restore it as prompted. Enrollment requires exactly one boolean value to change and return. It sends no switching commands. SAVE writes plaintext credentials on the server in the owner-only file `hp/smartlife/output/local.json`. Reserve the plug address on your router and repeat enrollment if it changes.
4. Use `python3 preview.py lights` to configure verified switches and any enrolled plugs. Unenrolled plugs have no control route. Use `python3 preview.py lights local` to require all lamp mappings. Both commands update staging Docker services.
5. Test each enrolled lamp in both directions and verify the physical result.

The preview lighting container reads a separate owner-only configuration at `hp/lights/config.json` containing local keys. Restrict both files and their backups. Local operation supports 3.3/3.4 plug protocols with one verified switch per plug. Use a separate preview host for each household.

## License

Cottage Control is available under the [MIT License](LICENSE).

### Household and guest access in the private lighting preview

After deploying the lights stage, have the person sign in with Google through the private preview. Sign-in alone grants no access. From the management computer run `python3 -B preview.py access`, enter their verified email when prompted and review the details before typing `APPLY`. Choose one operation.

- `household` enables ongoing access without administrator privileges.
- `guest` requires a future expiration with an explicit UTC offset. Repeat the operation to change the end time.
- `revoke` removes the membership. Server checks apply on the next request. The person can refresh or select **Check access again** after approval.

Both roles can use the dashboard, guide and transit, operate approved local switches outside the master bedroom and bathroom, and add or remove their own device favorites. They cannot change device definitions, use legacy webhooks, configure automations or administer users. Review shared guide content before granting access. The preview still requires a private tunnel.

Run `bash tests/member-access.sh` from the repository to exercise the views with synthetic users and devices in an isolated PostgreSQL instance. It installs a temporary copy of PGlite and uses the example profile.

## Migration backlog

These items are deferred and do not block the rest of the migration.

- [ ] **Garage door control (myQ).** Continue using the myQ app. When work resumes, identify the opener motor's manufacturer and model separately from the add-on hub. Check supported local control options and get approval for any additional costs before proceeding. Keep garage commands disabled until safety and access checks pass. Approved guests may operate the door only during their access window and may never change its configuration.
- [ ] **Local lamp control.** Resume Smart Life and GHome enrollment separately. Verify each outlet and its state before enabling local control.

### Optional Cloudflare connector

For a new, empty, remotely managed tunnel, select Docker in Cloudflare. Run `bash tunnel/connect.sh HOST` on the management Mac, using the existing trusted SSH alias matching the server hostname. Paste the token or single-line Docker command only at the hidden prompt. Keep the token out of chat, Git and terminal commands.

The script pulls the official cloudflared image, uses its resolved digest and runs a persistent non-root container on a dedicated Docker bridge. It stores the token under `/etc/cottage-tunnel` on the server. No host ports are published. Check the tunnel status in Cloudflare. To stop it persistently, run `sudo docker update --restart=no cottage-tunnel && sudo docker stop cottage-tunnel` on the server.

This step adds no routes. Existing remote tunnel routes would take effect when it connects, so use a fresh tunnel. Leave the private web preview isolated. Test with a fixed HTTP status route before deploying a separate HTTPS origin. Run `bash tunnel/test.sh` for offline checks.

### Read-only HTTPS staging

Keep the tunnel on its fixed test response during installation. Add the exact HTTPS origin and its `/auth/v1/callback` URL to the existing Google web client. Preserve the localhost entries. Use the verified lighting preview and tunnel networks as prerequisites. From the Mac run `python3 -B preview.py https stage.example.org` with your staging hostname.

The separate `cottage-https` Compose project runs a second copy of the same Auth version against the existing preview database. It shares the preview's signing secret and account records, so sign-in and logout can affect sessions. New signups are disabled. The staging UI checks the owner profile. The read API retains the preview's database access policies. Device commands, favorites writes and transit function calls are blocked. No host port is published.

Wait for the origin checks to pass. Only then change the staging tunnel route to `http://stage-web:8080`, preserving the original Host and forwarded protocol. Test Google sign-in, read access, sign-out and denial of unauthorized access before any production changes. To take staging offline, return its route to `http_status:204` and stop the two staging services. Keep the main domain and existing SSH preview separate.

### Production rehearsal

Run `python3 -B production.py --check example.org` after bootstrap, replacing the hostname with the intended bare domain. The command compiles a temporary release with synthetic inventory and an anonymous-key placeholder, prints the Google callback and discards the release. It never deploys. Keep the existing read-only HTTPS rehearsal separate.

The production UI shows configured switches, personal device favorites, the guide and transit. Only the verified owner sees guest settings. Enter a Google email and a future expiration in your local time, then share the site's /auth URL manually. No email is sent. Signing in with Google can create an account, but reading household content requires separate authorization. Pending invitations are claimed by verified matching identities. Revocation removes access at the next server check. Existing pages recheck membership on focus and at most every 30 seconds while active.

Before cutover, verify the staging login, backups and recovery, and register the exact production callback. The release expects the existing private database and REST network, a reviewed Nginx digest, live Google credentials, the local lighting image, and restricted server-only switch and CTA files. Apply the access SQL transaction and substitute the anonymous browser key only during an approved installation. Test owner and guest sign-in, expiration, denial and confirmed switch state before changing the primary route. Keep the previous host available for rollback. Never commit rendered releases or credentials.

From the home network, run `python3 -B production.py --preflight example.org` with the intended domain and a private household profile. This builds locally and sends a temporary Compose file, check script and rollback-only SQL to the configured SSH host. It needs sudo to inspect Docker, check for a recent encrypted backup and run the SQL transaction. The database rehearsal can briefly lock views. It leaves the tunnel and running services unchanged. A pass does not establish Google callback registration or backup restorability.

### First private production installation

Register the exact callback displayed by the offline build on the existing staging Google client. Keep its current callbacks. With the staging deployment running and a recent backup, run `python3 -B production.py --install example.org` from the Mac with the intended domain. This repeats preflight and starts the separate cottage-live Compose project on the HP. Two sudo prompts are possible. The installer uses the existing database and REST service. It deliberately enables Google sign-ups for guests while data access remains approval-gated. It checks service health, denial paths, switch inventory and the redirect target, then commits the database access transaction. No host ports are published.

Keep the current public route until the installation succeeds. The intended tunnel origin is `http://live-web:8080` with the original Host and forwarded protocol. Actual public Google login requires a separate routing change and test. If checks fail before SQL commit the installer attempts to stop only the new project. If SSH disconnects, inspect the cottage-live containers and the private .live-release marker before retrying. Release folders can contain private settings and must remain outside Git. To stop the installed application without affecting staging, remove its public route first and stop only the cottage-live project. The shared database retains its access objects.

### Read-only production review

From the Mac, run `python3 -B review-host.py servername --production example.org --via servername-remote`. Substitute the actual short hostname, bare domain and trusted SSH alias. Omit the final two arguments when the hostname itself is the SSH alias. The public checks use unauthenticated GET requests and inspect the Google redirect without following it. The server checks verify the short hostname before requesting sudo, report container bindings and file permissions, and use a read-only database transaction. Review each section for unexpected results. Backup freshness alone cannot confirm recoverability.
