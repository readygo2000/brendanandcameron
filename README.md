# Cottage Control

Cottage Control brings lighting, a household guide, and Chicago transit arrivals into one web app. The self-hosting work lives on `migration/cottage-hp`. The preview supports Google sign-in and direct control of compatible Tapo switches. Four lamp routes still depend on IFTTT. The Smart Life tools can discover devices and check one lamp's status.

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

The lighting path expects Tapo switches and on/off lamps with legacy webhook mappings. Use `tapo` for switch discovery before enabling lights. Other discovery actions are `smartlife`, `smartlife match`, and `smartlife floor`. The last reads the configured probe lamp. The optional `tapo test-switch` can physically toggle the configured switch after confirmation.

This preview still depends on the existing Cottage Control export format. Historical migrations and the hosted help function include room defaults. Invitations use the current browser origin, so send them only from a host recipients can reach. Native builds use `COTTAGE_APP_ID` and `COTTAGE_APP_NAME`. Set the original bundle ID before updating an existing native app.

The optional Mac relay now accepts explicit arguments with `zsh sync-source-hp.zsh HOST USER OWNER REPO BRANCH`. It handles one clean HTTPS mirror at a time. Use Git directly on the server for SSH-based development checkouts.

For a lighting change, include a simulated success case and a denied or failed command. Describe which checks you ran and whether any physical hardware was involved. Omit real addresses, account details, device identifiers, and access codes from reports and screenshots.

## License

Cottage Control is available under the [MIT License](LICENSE).
