# Cloud Run deploy (hybrid mode)

Project `ssp-profile`, region `us-central1`, service `profile-backend` (matches the Firebase Hosting `/api/**` rewrite).
The API serves the gated resume (email OTP), `/api/me`, admin endpoints (including the Studio, inbox and insights), the public contact API (`POST /api/contact`), the public release feed (`/api/public/releases/**`) and `/api/health`.

The shipped UI defaults to `VITE_CONTACT_MODE=api`, so the contact form posts to this service. **Deploy this service with `CONTACT_ENABLED=true` (below) before the hosting release that ships contact mode `api`**; with it off, the form returns 503. Redis cache stays off (`CACHE_ENABLED=false`).

Run these yourself; nothing here has been executed.

```sh
export PROJECT=ssp-profile REGION=us-central1 SERVICE=profile-backend
export BUCKET=${PROJECT}-profile-private-media
gcloud config set project $PROJECT
gcloud services enable run.googleapis.com artifactregistry.googleapis.com secretmanager.googleapis.com storage.googleapis.com
```

## 1. Private media bucket (resume)

```sh
gcloud storage buckets create gs://$BUCKET --location=$REGION --uniform-bucket-level-access --public-access-prevention
gcloud storage cp /path/to/resume.pdf gs://$BUCKET/private/resume.pdf
```

Mount path is `/var/lib/profile/media`, so the app reads `/var/lib/profile/media/private/resume.pdf`.

## 2. Service account and access

```sh
gcloud iam service-accounts create profile-backend-sa --display-name="profile-backend runtime"
SA=profile-backend-sa@$PROJECT.iam.gserviceaccount.com
gcloud storage buckets add-iam-policy-binding gs://$BUCKET --member=serviceAccount:$SA --role=roles/storage.objectViewer
```

## 3. Secrets (Secret Manager)

```sh
openssl rand -hex 32 | gcloud secrets create inquiry-ip-salt --data-file=-
openssl rand -hex 32 | gcloud secrets create otp-secret --data-file=-
openssl rand -hex 32 | gcloud secrets create release-callback-secret --data-file=-
printf '%s' '<Resend (or provider) API key>' | gcloud secrets create email-key --data-file=-
printf '%s' '<Cloudflare Turnstile secret key>' | gcloud secrets create turnstile-secret --data-file=-
printf '%s' '<Auth0 subject of the owner, e.g. auth0|abc123>' | gcloud secrets create admin-owner-sub --data-file=-
printf '%s' '<fine-grained GitHub PAT, see below>' | gcloud secrets create github-dispatch-token --data-file=-
printf '%s' 'jdbc:postgresql://<host>:5432/postgres?sslmode=verify-full' | gcloud secrets create db-url --data-file=-
printf '%s' '<db user>' | gcloud secrets create db-username --data-file=-
printf '%s' '<db password>' | gcloud secrets create db-password --data-file=-
for s in inquiry-ip-salt otp-secret release-callback-secret email-key turnstile-secret admin-owner-sub github-dispatch-token db-url db-username db-password; do
  gcloud secrets add-iam-policy-binding $s --member=serviceAccount:$SA --role=roles/secretmanager.secretAccessor
done
```

`GITHUB_DISPATCH_TOKEN` is a fine-grained personal access token limited to this repository with **Actions: Read and write** (it only dispatches `deploy.yml`) and Metadata: Read. Rotate it before it expires. `RELEASE_CALLBACK_SECRET` signs the per-release tokens the deploy workflow uses to fetch a snapshot and report status; any value of 32+ random bytes works.

## 4. Build and deploy

```sh
gcloud run deploy $SERVICE --source . --region $REGION --service-account $SA \
  --allow-unauthenticated \
  --execution-environment gen2 \
  --add-volume name=media,type=cloud-storage,bucket=$BUCKET,readonly=true \
  --add-volume-mount volume=media,mount-path=/var/lib/profile/media \
  --set-env-vars SPRING_PROFILES_ACTIVE=prod,PROFILE_MEDIA_ROOT=/var/lib/profile/media,AUTH_ISSUER=https://sravanastech.us.auth0.com/,AUTH_AUDIENCE=<your Auth0 API identifier>,CONTACT_ENABLED=true,NOTIFICATIONS_ENABLED=true,EMAIL_MODE=provider,EMAIL_FROM=<verified sender>,EMAIL_RECIPIENT=<inbox that receives inquiries>,TURNSTILE_ALLOWED_HOSTNAMES=sravanasparimi.com,www.sravanasparimi.com,RESUME_OTP_ENABLED=true,PUBLISHING_ENABLED=true,RELEASE_CALLBACK_BASE=https://sravanasparimi.com,GITHUB_OWNER=<github owner>,GITHUB_REPO=<github repo name>,CACHE_ENABLED=false \
  --set-secrets DB_URL=db-url:latest,DB_USERNAME=db-username:latest,DB_PASSWORD=db-password:latest,INQUIRY_IP_SALT=inquiry-ip-salt:latest,OTP_SECRET=otp-secret:latest,EMAIL_KEY=email-key:latest,TURNSTILE_SECRET=turnstile-secret:latest,ADMIN_OWNER_SUB=admin-owner-sub:latest,GITHUB_DISPATCH_TOKEN=github-dispatch-token:latest,RELEASE_CALLBACK_SECRET=release-callback-secret:latest \
  --memory 768Mi --cpu 1 --min-instances 0 --max-instances 2
```

Notes
- `--allow-unauthenticated` is needed so Firebase Hosting can reach it; the app enforces Auth0 JWTs itself.
- Replace the issuer domain with your real Auth0 tenant (must end with `/`, must be https) and the audience with the API identifier used by the UI.
- The read-only volume must stay read-only: the app never writes in hybrid mode (capture/renderer paths are off).
- Flyway runs on startup with `baseline-on-migrate` at version 8. If the DB was created from `scripts/supabase_init.sql`, it is baselined at V8 and only V9+ apply. The DB user needs DDL rights for future migrations (or set `DB_MIGRATION_USERNAME` / `DB_MIGRATION_PASSWORD`).
- To update only config later: `gcloud run services update $SERVICE --region $REGION --update-env-vars KEY=VALUE`.

## 5. Verify

```sh
URL=$(gcloud run services describe $SERVICE --region $REGION --format='value(status.url)')
curl -s $URL/api/health
curl -si $URL/api/resume | head -1                 # expect 401
curl -si https://<your-hosting-domain>/api/health  # expect 200 through Firebase rewrite
```

Then sign in on the site and open the resume: expect 200 application/pdf (503 means the bucket object or mount is missing).

## Environment reference (production)

| Variable | Kind | Needed for |
|----------|------|-----------|
| `CONTACT_ENABLED=true` | env | contact form API (`POST /api/contact`) |
| `NOTIFICATIONS_ENABLED=true`, `EMAIL_MODE=provider` | env | outbox worker that emails inquiries and inbox replies |
| `EMAIL_KEY` | secret | provider API key (`EMAIL_ENDPOINT` defaults to Resend) |
| `EMAIL_FROM`, `EMAIL_RECIPIENT` | env | verified sender and the inbox that receives inquiries; also the From of admin inbox replies |
| `INQUIRY_IP_SALT` | secret | hashing client IPs for contact rate limits (16+ chars, validated at startup) |
| `TURNSTILE_SECRET`, `TURNSTILE_ALLOWED_HOSTNAMES` | secret, env | Cloudflare Turnstile verification for contact and resume OTP (`TURNSTILE_ENABLED` defaults true) |
| `RESUME_OTP_ENABLED=true`, `OTP_SECRET`, `OTP_TRUSTED_PROXY_HOPS` | env, secret | resume email OTP gate |
| `ADMIN_OWNER_SUB` | secret | break-glass owner (Auth0 subject) |
| `PUBLISHING_ENABLED=true` | env | Site Studio publish endpoints |
| `GITHUB_DISPATCH_TOKEN` | secret | dispatches `deploy.yml` on publish (fine-grained PAT, Actions: write) |
| `RELEASE_CALLBACK_SECRET` | secret | signs release tokens used by the deploy workflow |
| `RELEASE_CALLBACK_BASE` | env | public base URL the workflow calls back, `https://sravanasparimi.com` |
| `GITHUB_OWNER`, `GITHUB_REPO` | env | repository whose workflow is dispatched (check the defaults match the real repo) |

Startup fails if contact is enabled with capture mode, notifications are off, or the salt is shorter than 16 chars. Client IP is taken from `X-Forwarded-For` (`server.forward-headers-strategy=framework`).

### GitHub repository settings used by the hosting deploy

Secrets: `VITE_AUTH0_DOMAIN`, `VITE_AUTH0_CLIENT_ID`, `VITE_AUTH0_CALLBACK_URL`, `VITE_AUTH0_AUDIENCE`, `VITE_TURNSTILE_SITE_KEY` (must be a real Turnstile site key; the build rejects Cloudflare test keys unless `VITE_CONTACT_MODE=web3forms`), optional `VITE_GOOGLE_SITE_VERIFICATION`, `VITE_BING_SITE_VERIFICATION`, `INDEXNOW_KEY`. `VITE_WEB3FORMS_ACCESS_KEY` is only needed for the legacy `web3forms` contact mode.
Variables (optional): `VITE_GA_MEASUREMENT_ID`, and `RELEASE_CALLBACK_BASE` (default `https://sravanasparimi.com`).

Manual runs of **Deploy hosting** now build from the latest live Studio release (`GET /api/public/releases/latest`), so a code-only deploy no longer reverts published content. A 404 (no release yet) builds the bundled content; any other error fails the run. The backend must therefore be reachable from GitHub runners.

## Branch protection (apply in GitHub settings)

Studio publishes build and deploy `main`, so protect it. Settings, Branches, rule for `main`:
- Require a pull request before merging.
- Require status checks: `Profile UI CI / build-and-lint`, `Profile application CI / verify` (and `UI quality / lighthouse` if you want it blocking). Require branches to be up to date.
- Block force pushes and deletions.
- Optionally, Settings, Actions, General: require actions to be pinned to a full-length commit SHA (all workflows already are), and restrict the Workload Identity provider's attribute condition to `ref == refs/heads/main`.

Also enable Dependabot security alerts. The weekly **Security audit** workflow (npm audit and OSV scan) goes red when a high advisory appears; PR CI only fails on high-severity production advisories.
