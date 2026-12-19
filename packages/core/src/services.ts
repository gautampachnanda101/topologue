import { MORE_PROVIDERS } from './services-more.js';

/**
 * The cloud services Topologue knows by name, each with the shape that draws it.
 * `icon aws:lambda` and `icon azure:cosmos-db` find their shape here. The drawings are Topologue's own,
 * not the vendors' logos. A name that is not listed still gets a shape: see `serviceShape`.
 */
const table = (provider: string, lines: string): [string, string][] =>
  lines.split(/\s+/).filter(Boolean).map((pair) => {
    const [name, shape] = pair.split('=') as [string, string];
    return [`${provider}:${name}`, shape];
  });

const AWS = `
ec2=vm lightsail=vm ec2autoscaling=vm autoscaling=vm outposts=datacenter wavelength=edge-function localzones=datacenter snow=archive snowball=archive snowcone=archive snowmobile=archive
ecs=container fargate=container eks=k8s-cluster ecr=registry apprunner=container elasticbeanstalk=container beanstalk=container batch=batch-job lambda=function lambdaedge=edge-function
serverlessapplicationrepository=registry sam=pipeline proton=pipeline copilot=cli
s3=bucket glacier=archive s3glacier=archive ebs=disk efs=file-system fsx=file-system storagegateway=file-system backup=backup datasync=etl transferfamily=file-system elasticdisasterrecovery=backup drs=backup
rds=database aurora=database dynamodb=document-db dax=cache documentdb=document-db neptune=graph-db timestream=time-series keyspaces=database qldb=ledger memorydb=cache elasticache=cache redshift=data-warehouse
athena=search-index glue=etl gluedatabrew=etl lakeformation=data-lake emr=etl datapipeline=pipeline datazone=data-catalog clean-rooms=lock cleanrooms=lock dataexchange=data-catalog finspace=data-warehouse opensearch=search-index opensearchservice=search-index elasticsearch=search-index cloudsearch=search-index quicksight=dashboard
kinesis=stream kinesisfirehose=stream kinesisdatafirehose=stream firehose=stream kinesisdatastreams=stream kinesisdataanalytics=stream kinesisvideostreams=stream msk=event-bus kafka=event-bus mq=queue sqs=queue sns=topic eventbridge=event-bus cloudwatchevents=event-bus stepfunctions=workflow swf=workflow mwaa=workflow appflow=etl eventscheduler=scheduler scheduler=scheduler
apigateway=api-gateway appsync=api-gateway apigatewayv2=api-gateway
vpc=network subnet=subnet privatelink=peering vpcpeering=peering transitgateway=router internetgateway=nat-gateway natgateway=nat-gateway directconnect=network sitetositevpn=vpn vpn=vpn clientvpn=vpn cloudmap=dns route53=dns route53resolver=dns globalaccelerator=router cloudfront=cdn elb=load-balancer alb=load-balancer nlb=load-balancer gwlb=load-balancer loadbalancer=load-balancer appmesh=service-mesh vpclattice=service-mesh networkfirewall=firewall networkmanager=network
waf=firewall shield=ddos firewallmanager=firewall guardduty=siem inspector=siem macie=siem securityhub=siem detective=siem securitylake=siem iam=identity iamidentitycenter=identity sso=identity cognito=identity directoryservice=identity activedirectory=identity ram=lock verifiedpermissions=lock
secretsmanager=vault kms=key cloudhsm=vault acm=certificate certificatemanager=certificate privateca=certificate artifact=report auditmanager=report config=monitoring controltower=admin organizations=admin servicecatalog=registry systemsmanager=admin ssm=admin trustedadvisor=monitoring healthdashboard=alert personalhealthdashboard=alert
cloudwatch=monitoring cloudwatchlogs=logging cloudtrail=logging xray=monitoring managedgrafana=dashboard grafana=dashboard prometheus=monitoring managedprometheus=monitoring opentelemetry=monitoring distro=monitoring
sagemaker=ml-model bedrock=ai-agent comprehend=ai-agent rekognition=ai-agent textract=ai-agent transcribe=ai-agent translate=ai-agent polly=ai-agent lex=bot kendra=search-index personalize=ml-model forecast=ml-model frauddetector=ml-model lookoutmetrics=ml-model codeguru=ml-model codewhisperer=ai-agent qdeveloper=ai-agent qbusiness=ai-agent amazonq=ai-agent panorama=ml-model deeplearning=training deepracer=training augmentedai=ml-model featurestore=feature-store
ses=email pinpoint=notification chime=chat connect=chat workmail=email workdocs=file-system workspaces=browser appstream=browser sumerian=browser
iot=iot iotcore=iot iotgreengrass=iot greengrass=iot iotanalytics=iot iotevents=iot iotsitewise=iot iottwinmaker=iot iotfleetwise=iot freertos=iot
codecommit=git-repo codebuild=pipeline codedeploy=pipeline codepipeline=pipeline codeartifact=registry codestar=pipeline cloud9=notebook cloudshell=cli amplify=static-site devopsguru=monitoring cdk=sdk cloudformation=pipeline cloudformationstack=pipeline
fis=batch-job faultinjectionservice=batch-job resiliencehub=monitoring
managedblockchain=blockchain qldbledger=ledger braket=training groundstation=satellite robomaker=sensor
mediaconvert=pipeline medialive=stream mediapackage=stream mediastore=file-system elastictranscoder=pipeline ivs=stream interactivevideo=stream kinesisvideo=stream
migrationhub=pipeline dms=etl databasemigrationservice=etl applicationmigration=pipeline mgn=pipeline schemaconversion=etl
location=sensor locationservice=sensor gamelift=server gamesparks=server
simpledb=database simpleemailservice=email simplequeueservice=queue simplenotificationservice=topic simplestorageservice=bucket
elasticloadbalancing=load-balancer elasticcontainerservice=container elasticcontainerregistry=registry elastickubernetesservice=k8s-cluster elasticcompute=vm
`;

const AZURE = `
vm=vm virtualmachines=vm vmss=vm virtualmachinescalesets=vm availabilityset=vm batch=batch-job cloudservices=vm servicefabric=microservice azurevmwaresolution=vm dedicatedhost=server baremetal=server
aks=k8s-cluster kubernetes=k8s-cluster containerinstances=container aci=container containerapps=container containerregistry=registry acr=registry appservice=container webapps=browser staticwebapps=static-site functions=function azurefunctions=function springapps=microservice
sql=database sqldatabase=database sqlmanagedinstance=database sqlserver=database postgresql=database mysql=database mariadb=database cosmosdb=document-db cosmos=document-db redis=cache cache=cache rediscache=cache tableStorage=document-db tablestorage=document-db datalake=data-lake datalakestorage=data-lake adls=data-lake synapse=data-warehouse synapseanalytics=data-warehouse databricks=etl hdinsight=etl datafactory=etl dataexplorer=time-series kusto=time-series purview=data-catalog streamanalytics=stream timeseriesinsights=time-series analysisservices=data-warehouse fabric=lakehouse powerbi=dashboard
blob=bucket blobstorage=bucket storage=bucket storageaccount=bucket files=file-system azurefiles=file-system netappfiles=file-system disk=disk manageddisk=disk datashare=data-catalog importexport=archive databox=archive backup=backup sitesrecovery=backup recoveryservicesvault=backup archivestorage=archive queuestorage=queue
servicebus=queue eventhub=stream eventhubs=stream eventgrid=event-bus notificationhubs=notification logicapps=workflow durablefunctions=workflow powerautomate=workflow scheduler=scheduler
apim=api-gateway apimanagement=api-gateway apigateway=api-gateway signalr=webhook webpubsub=webhook
vnet=network virtualnetwork=network subnet=subnet loadbalancer=load-balancer applicationgateway=load-balancer appgateway=load-balancer trafficmanager=load-balancer frontdoor=cdn cdn=cdn dns=dns privatedns=dns expressroute=network vpngateway=vpn virtualwan=network virtualnetworkgateway=vpn natgateway=nat-gateway routetable=router firewall=firewall firewallmanager=firewall ddosprotection=ddos waf=firewall privatelink=peering privateendpoint=peering bastion=lock networkwatcher=monitoring
entra=identity entraid=identity activedirectory=identity aad=identity ad=identity adb2c=identity b2c=identity managedidentity=identity ad-ds=identity privilegedidentitymanagement=lock conditionalaccess=mfa mfa=mfa
keyvault=vault managedhsm=vault dedicatedhsm=vault defender=siem defenderforcloud=siem securitycenter=siem sentinel=siem policy=lock blueprints=lock purviewgovernance=lock confidentialledger=ledger
monitor=monitoring applicationinsights=monitoring loganalytics=logging activitylog=logging diagnostics=logging alerts=alert advisor=monitoring servicehealth=alert resourcehealth=monitoring costmanagement=report managementgroups=admin subscriptions=admin resourcegroups=admin arc=admin automation=scheduler
openai=ai-agent azureopenai=ai-agent cognitiveservices=ai-agent machinelearning=ml-model ml=ml-model aiservices=ai-agent aisearch=search-index cognitivesearch=search-index search=search-index botservice=bot languageservice=ai-agent speech=ai-agent vision=ai-agent computervision=ai-agent faceapi=ai-agent translator=ai-agent formrecognizer=ai-agent documentintelligence=ai-agent anomalydetector=ml-model personalizer=ml-model custom-vision=ml-model aifoundry=ai-agent
iothub=iot iotcentral=iot iotedge=iot digitaltwins=iot maps=sensor sphere=iot timeseries=time-series
devops=pipeline pipelines=pipeline repos=git-repo boards=dashboard artifacts=registry testplans=pipeline devtestlabs=pipeline loadtesting=batch-job chaosstudio=batch-job appconfiguration=file-system
communicationservices=chat email=email acs=chat notification=notification
mediaservices=stream videoindexer=stream livevideo=stream
migrate=pipeline databasemigration=etl dms=etl siterecovery=backup
blockchain=blockchain
`;

const GCP = `
computeengine=vm compute=vm gce=vm instancegroups=vm managedinstancegroup=vm bare-metal=server baremetal=server sole-tenant=server vmwareengine=vm batch=batch-job
gke=k8s-cluster kubernetesengine=k8s-cluster anthos=k8s-cluster autopilot=k8s-cluster cloudrun=container run=container cloudrunjobs=batch-job appengine=container cloudfunctions=function functions=function cloudfunctions2=function artifactregistry=registry containerregistry=registry cloudbuild=pipeline build=pipeline clouddeploy=pipeline deploy=pipeline cloudcode=sdk cloudshell=cli cloudworkstations=browser sourcerepositories=git-repo
cloudsql=database sql=database spanner=database alloydb=database bigtable=document-db firestore=document-db datastore=document-db memorystore=cache redis=cache memcached=cache bigquery=data-warehouse bigqueryomni=data-warehouse dataflow=stream dataproc=etl datafusion=etl dataprep=etl dataplex=data-catalog datacatalog=data-catalog datastream=stream composer=workflow looker=dashboard lookerstudio=dashboard datastudio=dashboard analyticshub=data-catalog biglake=lakehouse
storage=bucket cloudstorage=bucket gcs=bucket persistentdisk=disk filestore=file-system backupdr=backup backupanddr=backup transferservice=etl storagetransfer=etl transferappliance=archive
pubsub=topic pubsublite=topic eventarc=event-bus tasks=queue cloudtasks=queue workflows=workflow scheduler=scheduler cloudscheduler=scheduler
apigee=api-gateway apigateway=api-gateway endpoints=api-gateway cloudendpoints=api-gateway
vpc=network subnet=subnet vpn=vpn cloudvpn=vpn interconnect=network cloudrouter=router router=router cloudnat=nat-gateway nat=nat-gateway loadbalancing=load-balancer loadbalancer=load-balancer cloudcdn=cdn cdn=cdn mediacdn=cdn dns=dns clouddns=dns armor=firewall cloudarmor=firewall firewall=firewall cloudfirewall=firewall ids=siem clouds-ids=siem servicedirectory=dns servicemesh=service-mesh trafficdirector=service-mesh networkconnectivity=network privateserviceconnect=peering vpcpeering=peering networkintelligence=monitoring
iam=identity identityplatform=identity identityawareproxy=proxy iap=proxy beyondcorp=identity cloudidentity=identity managedad=identity secretmanager=vault kms=key cloudkms=key hsm=vault cloudhsm=vault certificatemanager=certificate privateca=certificate securitycommandcenter=siem scc=siem chronicle=siem recaptcha=bot recaptchaenterprise=bot websecurityscanner=siem vpcservicecontrols=lock accesscontextmanager=lock orgpolicy=lock assuredworkloads=lock
monitoring=monitoring cloudmonitoring=monitoring logging=logging cloudlogging=logging trace=monitoring cloudtrace=monitoring profiler=monitoring debugger=monitoring errorreporting=alert alerting=alert operations=monitoring stackdriver=monitoring managedprometheus=monitoring
vertexai=ml-model vertex=ml-model automl=ml-model aiplatform=ml-model gemini=ai-agent palm=llm geminiapi=llm vertexsearch=search-index agentbuilder=ai-agent dialogflow=bot contactcenterai=bot naturallanguage=ai-agent vision=ai-agent visionai=ai-agent speechtotext=ai-agent texttospeech=ai-agent translation=ai-agent documentai=ai-agent videointelligence=ai-agent recommendations=ml-model recommendationsai=ml-model timeseriesinsights=time-series notebooks=notebook workbench=notebook colab=notebook tpu=training featurestore=feature-store vectorsearch=vector-db matchingengine=vector-db
iotcore=iot
firebase=mobile firebaseauth=identity firebasehosting=static-site firebasestorage=bucket realtimedatabase=document-db crashlytics=monitoring remoteconfig=file-system fcm=notification cloudmessaging=notification
migrate=pipeline databasemigration=etl dms=etl migratetovirtualmachines=pipeline
mediatranscoder=pipeline livestream=stream videostitcher=stream
healthcare=database healthcareapi=api-gateway lifesciences=etl
gamingservers=server agones=server
earthengine=satellite maps=sensor mapsplatform=sensor
costmanagement=report billing=report resourcemanager=admin projects=admin organization=admin assetinventory=data-catalog recommender=monitoring
`;

/** Every named service, by `provider:name` with letters and digits only. */
export const SERVICE_SHAPES: Readonly<Record<string, string>> = Object.freeze(
  Object.fromEntries([...table('aws', AWS), ...table('azure', AZURE), ...table('gcp', GCP), ...Object.entries(MORE_PROVIDERS).flatMap(([provider, lines]) => table(provider, lines))].map(([key, shape]) => [key.toLowerCase().replace(/[^a-z0-9:]/g, ''), shape])),
);

/** Words that say what a service is, for a name that is not listed. */
const NAME_WORDS: readonly (readonly [string, string])[] = [
  ['kubernetes', 'k8s-cluster'], ['container', 'container'], ['function', 'function'], ['lambda', 'function'], ['serverless', 'function'], ['queue', 'queue'], ['topic', 'topic'], ['stream', 'stream'], ['event', 'event-bus'],
  ['bus', 'event-bus'], ['workflow', 'workflow'], ['pipeline', 'pipeline'], ['build', 'pipeline'], ['deploy', 'pipeline'], ['repo', 'git-repo'], ['registry', 'registry'], ['database', 'database'], ['sql', 'database'],
  ['db', 'database'], ['nosql', 'document-db'], ['document', 'document-db'], ['graph', 'graph-db'], ['timeseries', 'time-series'], ['cache', 'cache'], ['redis', 'cache'], ['warehouse', 'data-warehouse'],
  ['lake', 'data-lake'], ['etl', 'etl'], ['catalog', 'data-catalog'], ['bucket', 'bucket'], ['blob', 'bucket'], ['storage', 'bucket'], ['disk', 'disk'], ['file', 'file-system'], ['backup', 'backup'],
  ['archive', 'archive'], ['gateway', 'api-gateway'], ['api', 'api-gateway'], ['balanc', 'load-balancer'], ['cdn', 'cdn'], ['dns', 'dns'], ['vpn', 'vpn'], ['network', 'network'], ['firewall', 'firewall'],
  ['waf', 'firewall'], ['identity', 'identity'], ['auth', 'identity'], ['directory', 'identity'], ['secret', 'vault'], ['vault', 'vault'], ['key', 'key'], ['certificate', 'certificate'], ['security', 'siem'],
  ['guard', 'siem'], ['monitor', 'monitoring'], ['trace', 'monitoring'], ['metric', 'monitoring'], ['log', 'logging'], ['alert', 'alert'], ['dashboard', 'dashboard'], ['report', 'report'],
  ['ml', 'ml-model'], ['machine', 'ml-model'], ['learning', 'ml-model'], ['model', 'ml-model'], ['ai', 'ai-agent'], ['intelligence', 'ai-agent'], ['bot', 'bot'], ['search', 'search-index'],
  ['iot', 'iot'], ['device', 'iot'], ['mail', 'email'], ['notification', 'notification'], ['chat', 'chat'], ['schedul', 'scheduler'], ['batch', 'batch-job'], ['compute', 'vm'], ['vm', 'vm'], ['server', 'server'],
  ['mobile', 'mobile'], ['web', 'browser'], ['static', 'static-site'], ['blockchain', 'blockchain'], ['ledger', 'ledger'], ['payment', 'payment'], ['migrat', 'pipeline'],
];

/** The cloud providers whose service names Topologue reads. */
const PROVIDERS = ['aws', 'azure', 'gcp', ...Object.keys(MORE_PROVIDERS)];

/**
 * The shape for `icon provider:name`. A listed service gets its shape. Any other service of a known provider
 * gets one from the words in its name, and otherwise the plain `cloud` shape, so that every service can be drawn.
 */
export function serviceShape(icon: string): string | undefined {
  const key = icon.toLowerCase().replace(/[^a-z0-9:]/g, '');
  const listed = SERVICE_SHAPES[key];
  if (listed !== undefined) return listed;
  const [provider, name] = key.split(':');
  if (name === undefined || !PROVIDERS.includes(provider!)) return undefined;
  const words = icon.toLowerCase().slice(icon.indexOf(':') + 1);
  return NAME_WORDS.find(([word]) => words.includes(word))?.[1] ?? 'cloud';
}
