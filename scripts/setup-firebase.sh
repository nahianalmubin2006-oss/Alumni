#!/usr/bin/env bash
# Run once, in Google Cloud Shell, by the owner of a Firebase project:
#   bash scripts/setup-firebase.sh PROJECT_ID
# Prepares the project for this website and lets this GitHub repository publish to it.
# No password or key is created: Google trusts GitHub's own short-lived identity, only for this
# repository and its main branch. The settings printed at the end are public web settings.
# To take the publishing permission back:
#   gcloud iam service-accounts delete github-publisher@PROJECT_ID.iam.gserviceaccount.com --project PROJECT_ID
set -euo pipefail
cd "$(dirname "$0")/.."

REPO="nahianalmubin2006-oss/Alumni"
REFS="['refs/heads/main']"
PROJECT="${1:?Give the project ID, for example: bash scripts/setup-firebase.sh alumnisphere-bd}"
ACCOUNT="github-publisher@$PROJECT.iam.gserviceaccount.com"
MAPPING="google.subject=assertion.sub,attribute.repository=assertion.repository,attribute.ref=assertion.ref"
CONDITION="assertion.repository == '$REPO' && assertion.ref in $REFS"
FINISHED=""
trap '[ -n "$FINISHED" ] || printf "\nNOT FINISHED. Send a screenshot of the lines above.\n"' EXIT
gc() { gcloud "$@" --project "$PROJECT" --quiet; }

# A new account can take a few seconds to become visible, so retry before giving up.
retry() {
  for _ in 1 2 3 4 5; do
    if "$@" >/dev/null; then return 0; fi
    sleep 5
  done
  return 1
}

if ! NUMBER="$(gcloud projects describe "$PROJECT" --format 'value(projectNumber)')" || [ -z "$NUMBER" ]; then
  echo "This Google account cannot open the project '$PROJECT'. Check the project ID."
  exit 1
fi
POOL="projects/$NUMBER/locations/global/workloadIdentityPools/github"

echo "==> 1/6 Turning on the Google services that publishing needs"
gc services enable iam.googleapis.com iamcredentials.googleapis.com sts.googleapis.com \
  cloudresourcemanager.googleapis.com firebase.googleapis.com firebasehosting.googleapis.com firebaserules.googleapis.com \
  firestore.googleapis.com identitytoolkit.googleapis.com serviceusage.googleapis.com

echo "==> 2/6 Creating the database (Mumbai, the closest region to Bangladesh)"
gc firestore databases describe --database "(default)" >/dev/null 2>&1 ||
  gc firestore databases create --database "(default)" --location asia-south1 --type firestore-native >/dev/null

echo "==> 3/6 Registering the website"
SETTINGS="$(TOKEN="$(gcloud auth print-access-token)" node scripts/register-web-app.mjs "$PROJECT")"

echo "==> 4/6 Creating the publisher account"
gc iam service-accounts describe "$ACCOUNT" >/dev/null 2>&1 ||
  gc iam service-accounts create github-publisher --display-name "GitHub website publisher"

echo "==> 5/6 Giving it only what publishing needs"
# Login domain list only: no access to customer accounts.
gc iam roles describe loginDomainEditor >/dev/null 2>&1 ||
  gc iam roles create loginDomainEditor --title "Login domain editor" --stage GA \
    --permissions firebaseauth.configs.get,firebaseauth.configs.update >/dev/null
for ROLE in roles/firebasehosting.admin roles/firebaserules.admin \
  roles/serviceusage.serviceUsageConsumer "projects/$PROJECT/roles/loginDomainEditor"; do
  retry gc projects add-iam-policy-binding "$PROJECT" \
    --member "serviceAccount:$ACCOUNT" --role "$ROLE" --condition None
done

echo "==> 6/6 Trusting this GitHub repository"
gc iam workload-identity-pools describe github --location global >/dev/null 2>&1 ||
  gc iam workload-identity-pools create github --location global --display-name "GitHub"
ACTION=create-oidc
if gc iam workload-identity-pools providers describe alumnisphere \
  --location global --workload-identity-pool github >/dev/null 2>&1; then
  ACTION=update-oidc
fi
gc iam workload-identity-pools providers "$ACTION" alumnisphere \
  --location global --workload-identity-pool github \
  --issuer-uri "https://token.actions.githubusercontent.com" \
  --attribute-mapping "$MAPPING" --attribute-condition "$CONDITION"
retry gc iam service-accounts add-iam-policy-binding "$ACCOUNT" \
  --role roles/iam.workloadIdentityUser \
  --member "principalSet://iam.googleapis.com/$POOL/attribute.repository/$REPO"

# Read it back, so DONE is only printed when GitHub will really be accepted.
STATE="$(gc iam workload-identity-pools providers describe alumnisphere \
  --location global --workload-identity-pool github --format 'value(state)')"
if [ "$STATE" != "ACTIVE" ]; then
  echo "GitHub access is '$STATE' instead of ACTIVE."
  exit 1
fi

FINISHED=1
echo
echo "DONE. Copy the lines between the two marks and send them to Claude."
echo "-----8<-----"
echo "$SETTINGS"
echo "-----8<-----"
