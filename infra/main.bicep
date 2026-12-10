targetScope = 'resourceGroup'

@description('Name of the existing Container Apps environment.')
param environmentName string = 'arena-private-env'

@description('Name of the existing Azure Container Registry.')
param registryName string = 'iadarenareg243bd0c9d'

@description('Name of the new Container App.')
param appName string = 'azure-ai-pricing'

@description('Location of the existing environment.')
param location string = 'westus2'

resource environment 'Microsoft.App/managedEnvironments@2026-07-01' existing = {
  name: environmentName
}

// Bootstrap with a public image so the system identity can receive AcrPull
// before the application image is configured.
resource app 'Microsoft.App/containerApps@2026-07-01' = {
  name: appName
  location: location
  identity: {
    type: 'SystemAssigned'
  }
  properties: {
    environmentId: environment.id
    workloadProfileName: 'Consumption'
    configuration: {
      activeRevisionsMode: 'Single'
      ingress: {
        external: false
        targetPort: 80
        transport: 'auto'
      }
    }
    template: {
      containers: [
        {
          name: appName
          image: 'mcr.microsoft.com/azuredocs/containerapps-helloworld:latest'
          resources: {
            cpu: json('0.25')
            memory: '0.5Gi'
          }
        }
      ]
      scale: {
        minReplicas: 0
        maxReplicas: 1
      }
    }
  }
}

module registryPull './acr-pull-role.bicep' = {
  name: 'azure-ai-pricing-acr-pull'
  params: {
    registryName: registryName
    appResourceId: app.id
    principalId: app.identity.principalId
  }
}

output appName string = app.name
