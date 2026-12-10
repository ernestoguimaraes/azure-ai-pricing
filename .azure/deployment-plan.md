# Azure Deployment Plan

> **Status:** Deployed

## 1. Project Overview

**Goal:** Publish Azure AI Pricing Studio in the existing Container Apps
environment and store its image in the requested Azure Container Registry.

**Path:** Modify an existing Node.js application.

## 2. Requirements

| Attribute | Value |
| --- | --- |
| Classification | Small demonstration |
| Budget | Cost-optimized |
| Subscription | ME-MngEnvMCAP214250-ernestog-GHBilling (`43bd0c9d-a4a0-40fa-816c-07845fe6cedc`); approved |
| Location | West US 2 (`westus2`); dictated by the requested existing environment; approved |
| Resource group | `RG-AI-DAY` |
| Environment | `arena-private-env`, existing, provisioned |
| Registry | `iadarenareg243bd0c9d.azurecr.io`, existing Basic registry |
| Public access | Internal ingress; approved default |

## 3. Components Detected

| Component | Technology | Path |
| --- | --- | --- |
| Web UI and pricing proxy | Node.js HTTP server; no runtime npm dependencies | `server.mjs`, `index.html`, `app.mjs`, `styles.css` |

The server currently listens on loopback and must listen on the container
interface for Container Apps ingress.

## 4. Recipe Selection

**Selected:** Azure CLI.

**Rationale:** Reuse the specifically named existing environment and registry;
avoid provisioning duplicate infrastructure. The Docker daemon was started
for local validation; use ACR Tasks for a remote image build if permitted.

## 5. Architecture

| Component | Azure Service | Configuration |
| --- | --- | --- |
| Web and pricing proxy | Container App `azure-ai-pricing` | Consumption; 0.25 vCPU, 0.5 GiB; 0–1 replicas; HTTP port 3000 |
| Container image | Existing Azure Container Registry | Remote build and push; no registry admin credentials |
| Image pull | Managed identity and registry pull role | Verify permissions and propagation |
| Logging | Existing environment configuration | Reuse existing resources |

The environment is not network-internal: `internal=false` and public network
access is enabled. The approved app ingress is internal, limiting access to
other apps in the environment.

## 6. Provisioning Limit Checklist

| Resource or capacity | Existing | Planned | Limit | Evidence |
| --- | --- | --- | --- | --- |
| Managed environments | 1 | Reuse existing; no new environment | 50 | `az quota list` and `az quota usage list`, Microsoft.App, westus2 |
| Consumption cores in environment | 1 | Up to 0.25 additional for one replica | 500 | `az containerapp env list-usages -g RG-AI-DAY -n arena-private-env` |
| Container apps | 5 in the selected environment | 1 new app; 6 total | No app-count quota returned by the queried Microsoft.App quota API or environment usage API | `az containerapp list` and quota queries; subject to service capacity |
| Container registries | Existing registry | Reuse existing; no new registry | Not applicable | `az acr show` |

The core allocation is within the reported environment quota. Other service
capacity and ACR Tasks authorization remain subject to Azure validation.
Source: [Container Apps quotas](https://learn.microsoft.com/en-us/azure/container-apps/quotas).

## 7. Execution Checklist

### Planning
- [x] Analyze workspace and identify requested resources.
- [x] Query subscription and environment quotas.
- [x] Confirm subscription, region, ingress visibility, and approve plan.

### Preparation
- [x] Research selected Container Apps and ACR deployment approach.
- [x] Add a minimal container image definition and adjust network binding.
- [x] Verify application locally and update deployment documentation.
- [x] Set status to Ready for Validation.

### Validation and Deployment
- [x] Invoke azure-validate and record actual validation proof.
  - [x] Core Azure CLI validation, including template compilation, validation, and what-if.
  - [x] Build and verify the container image.
  - [x] Validate applicable Azure policies.
  - [x] Verify Node.js runtime and registry role assignments.
- [x] Invoke azure-deploy and execute the approved deployment.
- [x] Verify image, revision health, network reachability, and pricing proxy.

## 8. Validation Proof

- Policy review, role review, and `node --test` were completed on
  2026-12-10, approximately 15:30-15:35 UTC-03:00. The core deployment
  validation and image build were completed in the preceding validation
  session; their exact timestamps were not recorded.
- Commands: `validate-deployment.ps1 -Scope group -ResourceGroup RG-AI-DAY
  -Subscription 43bd0c9d-a4a0-40fa-816c-07845fe6cedc`,
  `docker build -t azure-ai-pricing:validate .`, `node --test`,
  `docker run --rm --entrypoint node azure-ai-pricing:validate --version`,
  local HTTP requests to `/` and `/api/prices?region=eastus`, and Azure MCP
  `policy_assignment_list` with the approved tenant and resource group.
- The Azure CLI validation script passed compilation, ARM validation, and
  what-if for `RG-AI-DAY`; its summary reported 3 creates, 0 modifications,
  and 0 deletions. The Bicep compiler emitted BCP081 warnings because its
  local type definitions did not cover the selected resource API versions.
- The local image build succeeded. It runs Node.js v22.24.0, served the
  page with HTTP 200, and returned 2,739 price meters for `eastus`.
- The Azure MCP policy query initially returned 403; specifying the approved
  tenant and resource group returned inherited assignments. The deny
  initiative targets VM SKUs, AKS, VMSS, SQL, provisioned OpenAI, Sentinel,
  classic resources, and Key Vault HSM, not the planned Container App.
  The separately named classic resource blocking rule likewise does not
  target Container Apps. A policy requires MFA for user write operations.
  ARM validation and what-if succeeded; deployment remains subject to
  policy enforcement and identity authorization at execution time.
- Node.js 22 is a supported LTS major according to the
  [Node.js release schedule](https://nodejs.org/en/about/previous-releases);
  this deployment uses a Linux custom container rather than a platform
  runtime. The image contains v22.24.0 and local tests passed.
- [Container Apps supports Linux amd64 custom images](https://learn.microsoft.com/en-us/azure/container-apps/containers);
  the locally built image is Linux amd64.
- Static RBAC review: the app system identity receives `AcrPull` scoped only
  to the existing registry, which uses `LegacyRegistryPermissions`. The app
  accesses the public prices API and does not require other Azure data roles.
  The deploying CLI identity has subscription Owner. Role propagation and
  image pull remain post-deployment checks.
- Pre-deployment validation passed.

### Deployment verification

- The bootstrap deployment succeeded on 2026-12-10. ACR build `cce`
  published `azure-ai-pricing:20261210-1536` with digest
  `sha256:f82244e426cf3c935907ab097207361c398bd0b1923788418ce1ea24d6eda0b4`.
- Revision `azure-ai-pricing--0000001` is healthy and receives 100% of
  traffic. It uses 0.25 vCPU, 0.5 GiB, and 0-1 replicas. Ingress is
  internal on target port 3000.
- Live RBAC verification: the app system identity has `AcrPull` scoped to
  `iadarenareg243bd0c9d`. The registry configuration uses that identity.
- From the deployed replica, the internal HTTPS endpoint returned HTTP 200,
  and the local pricing proxy returned 2,739 meters for `eastus`.
- Endpoint:
  https://azure-ai-pricing.internal.jollybeach-afe34c0e.westus2.azurecontainerapps.io/
  (accessible within the Container Apps environment, not publicly).

## 9. Files to Generate or Modify

| File | Purpose |
| --- | --- |
| `.azure/deployment-plan.md` | Deployment decisions and validation |
| `Dockerfile` | Minimal Node.js container image |
| `.dockerignore` | Limit build context |
| `server.mjs` | Listen on the container network interface |
| `README.md` | Explain execution and deployment requirements |
| `infra/main.bicep` | Bootstrap the internal app and scope AcrPull to the existing registry |
| `infra/acr-pull-role.bicep` | Assign AcrPull to the app's managed identity at registry scope |

## 10. Next Steps

The bootstrap template uses a public placeholder image on port 80. Do not
reapply it to the deployed app without updating the deployment approach: it
would replace the application image and port configuration.
