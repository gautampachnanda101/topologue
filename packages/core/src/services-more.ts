/**
 * More providers whose services Topologue knows by name: `icon oracle:autonomous-database`, `icon cloudflare:workers`,
 * `icon kubernetes:ingress`. Like the AWS, Azure and Google Cloud list in services.ts, the drawings are Topologue's own.
 * Each line is `name=shape` pairs. Names are compared with letters and digits only.
 */
export const MORE_PROVIDERS: Readonly<Record<string, string>> = {
  oracle: `
compute=vm vm=vm baremetal=server bare-metal=server vmware=vm dedicatedvmhost=vm autoscaling=vm instancepools=vm
oke=k8s-cluster containerengine=k8s-cluster containerinstances=container containerregistry=registry ocir=registry functions=function apigateway=api-gateway
autonomousdatabase=database adb=database autonomousdatawarehouse=data-warehouse autonomousjson=document-db atp=database adw=database basedatabase=database exadata=database exadatacloud=database exacc=database dbsystems=database
mysqlheatwave=database heatwave=database mysql=database nosql=document-db nosqldatabase=document-db postgresql=database mongodbapi=document-db timesten=cache goldengate=etl databasemigration=etl
objectstorage=bucket archivestorage=archive blockvolume=disk bootvolume=disk filestorage=file-system fss=file-system datatransfer=archive storagegateway=file-system
vcn=network virtualcloudnetwork=network subnet=subnet loadbalancer=load-balancer networkloadbalancer=load-balancer nlb=load-balancer drg=router dynamicroutinggateway=router internetgateway=nat-gateway natgateway=nat-gateway servicegateway=nat-gateway fastconnect=network sitetositevpn=vpn vpn=vpn dns=dns trafficmanagement=dns networkfirewall=firewall waf=firewall webapplicationfirewall=firewall bastion=proxy
iam=identity identitydomains=identity identity=identity vault=vault keymanagement=key kms=key certificates=certificate cloudguard=siem securityzones=siem datasafe=siem accessgovernance=identity
streaming=stream queue=queue notifications=notification events=event-bus eventservice=event-bus integration=pipeline oic=pipeline apiplatform=api-gateway connectorhub=pipeline
monitoring=monitoring logging=logging loganalytics=logging apm=monitoring applicationperformancemonitoring=monitoring stackmonitoring=monitoring operationsinsights=report resourcemanager=pipeline terraform=pipeline devops=pipeline cloudshell=cli
dataflow=etl dataintegration=etl datacatalog=data-catalog datascience=notebook datalabeling=ml-model analytics=dashboard oac=dashboard businessintelligence=dashboard bigdata=data-lake bigdataservice=data-lake opensearch=search-index
ai=ai-agent aiservices=ai-agent vision=ai-agent language=ai-agent speech=ai-agent anomalydetection=ai-agent digitalassistant=bot generativeai=llm genai=llm
visualbuilder=browser apex=browser mobilehub=mobile blockchain=blockchain blockchainplatform=blockchain
fusion=system erp=system scm=system hcm=system cx=system netsuite=system siebel=system peoplesoft=system ebs=system jdedwards=system
outbound=datacenter cloudatcustomer=datacenter dedicatedregion=datacenter exadatacloudatcustomer=datacenter roving=archive
`,
  ibm: `
virtualserver=vm virtualservers=vm vsi=vm bareMetal=server baremetal=server powervirtualserver=vm powervs=vm classic=vm
kubernetesservice=k8s-cluster iks=k8s-cluster openshift=k8s-cluster roks=k8s-cluster codeengine=container containerregistry=registry cloudfunctions=function functions=function satellite=datacenter
db2=database db2warehouse=data-warehouse databasesforpostgresql=database postgresql=database mysql=database mongodb=document-db databasesformongodb=document-db redis=cache databasesforredis=cache elasticsearch=search-index databasesforelasticsearch=search-index etcd=key cloudant=document-db cassandra=database datastax=database informix=database netezza=data-warehouse
objectstorage=bucket cloudobjectstorage=bucket cos=bucket blockstorage=disk filestorage=file-system backup=backup
vpc=network subnet=subnet loadbalancer=load-balancer applicationloadbalancer=load-balancer transitgateway=router directlink=network vpn=vpn dns=dns cis=firewall cloudinternetservices=firewall securitygroups=firewall
eventstreams=stream mq=queue messagequeue=queue eventnotifications=notification appconnect=pipeline apiconnect=api-gateway datapower=api-gateway
iam=identity appid=identity secretsmanager=vault keyprotect=key hypprotect=key hpcs=vault hyperprotectcryptoservices=vault certificatemanager=certificate securityandcompliancecenter=siem scc=siem qradar=siem guardium=siem
monitoring=monitoring logs=logging loganalysis=logging activitytracker=logging instana=monitoring turbonomic=monitoring cloudpak=system
watson=ai-agent watsonx=llm watsonxai=llm watsonxdata=lakehouse watsonxgovernance=report watsonassistant=bot watsondiscovery=search-index watsonstudio=notebook watsonmachinelearning=ml-model naturallanguageunderstanding=ai-agent speechtotext=ai-agent texttospeech=ai-agent visualrecognition=ai-agent openscale=report
datastage=etl datafabric=data-catalog cloudpakfordata=data-catalog cognos=dashboard cognosanalytics=dashboard planninganalytics=dashboard
continuousdelivery=pipeline toolchain=pipeline schematics=pipeline terraform=pipeline cloudshell=cli
blockchain=blockchain hyperledger=blockchain zos=mainframe mainframe=mainframe zcloud=mainframe linuxone=mainframe powersystems=mainframe aix=server ibmi=mainframe cicstransactionserver=mainframe cics=mainframe ims=mainframe
`,
  alibaba: `
ecs=vm elasticcompute=vm simpleapplicationserver=vm swas=vm ebm=server elasticbaremetal=server ecsbaremetal=server autoscaling=vm ess=vm
ack=k8s-cluster containerservice=k8s-cluster acr=registry containerregistry=registry eci=container elasticcontainerinstance=container asm=service-mesh serverlessappengine=container sae=container functioncompute=function fc=function
rds=database polardb=database polardbx=database adb=data-warehouse analyticdb=data-warehouse analyticdbformysql=data-warehouse analyticdbforpostgresql=data-warehouse tablestore=document-db ots=document-db mongodb=document-db apsaradbformongodb=document-db redis=cache tairapsaradb=cache memcache=cache lindorm=time-series hbase=document-db clickhouse=data-warehouse selectdb=data-warehouse graphdatabase=graph-db gdb=graph-db tsdb=time-series dms=database dts=etl datatransmission=etl
oss=bucket objectstorage=bucket nas=file-system cpfs=file-system ebs=disk blockstorage=disk disk=disk hbr=backup hybridbackup=backup coldarchive=archive
vpc=network vswitch=subnet slb=load-balancer sloadbalancer=load-balancer alb=load-balancer nlb=load-balancer clb=load-balancer natgateway=nat-gateway eip=nat-gateway cen=router cloudenterprisenetwork=router expressconnect=network vpngateway=vpn smartaccessgateway=vpn privatelink=peering dns=dns alidns=dns pvtz=dns cdn=cdn dcdn=cdn globalaccelerator=cdn ga=cdn
waf=firewall webapplicationfirewall=firewall cloudfirewall=firewall ddosprotection=ddos antiddos=ddos ddos=ddos bastionhost=proxy securitycenter=siem sas=siem sddp=siem sensitivedataprotection=siem ram=identity resourceaccessmanagement=identity idaas=identity kms=key keymanagement=key certificates=certificate sslcertificates=certificate cloudhsm=vault secretsmanager=vault
mns=queue messageservicequeue=queue rocketmq=queue kafka=stream apachekafka=stream datahub=stream eventbridge=event-bus mse=service-mesh microserviceengine=service-mesh nacos=registry apigateway=api-gateway cloudmessage=notification directmail=email sms=sms smsservice=sms
sls=logging logservice=logging cms=monitoring cloudmonitor=monitoring arms=monitoring applicationrealtimemonitoring=monitoring actiontrail=logging oos=pipeline operationorchestration=pipeline resourcemanager=admin config=report cloudconfig=report terraform=pipeline
maxcompute=data-warehouse odps=data-warehouse dataworks=etl dataphin=data-catalog emapreduce=etl emr=etl flink=stream realtimecompute=stream hologres=data-warehouse quickbi=dashboard datav=dashboard opensearch=search-index elasticsearch=search-index
pai=ml-model machinelearningplatformforai=ml-model modelstudio=llm bailian=llm qwen=llm tongyi=llm intelligentspeech=ai-agent imagesearch=ai-agent ocr=ai-agent
codeup=git-repo devops=pipeline yunxiao=pipeline cloudshell=cli iot=iot iotplatform=iot linkwan=iot blockchainasaservice=blockchain baas=blockchain
`,
  tencent: `
cvm=vm cloudvirtualmachine=vm lighthouse=vm bm=server cloudbaremetal=server tke=k8s-cluster tkeserverless=k8s-cluster eks=k8s-cluster tcr=registry scf=function serverlesscloudfunction=function cloudrun=container tem=container autoscaling=vm
cdb=database tencentdb=database tdsql=database tdsqlc=database mysql=database postgresql=database mariadb=database sqlserver=database redis=cache memcached=cache mongodb=document-db cynosdb=database tdsqlcpostgresql=database keewidb=cache es=search-index elasticsearch=search-index tcaplus=document-db tcaplusdb=document-db tdmq=queue ckafka=stream cloudkafka=stream dts=etl cdw=data-warehouse dlc=data-lake emr=etl wedata=etl oceanus=stream
cos=bucket objectstorage=bucket cbs=disk cloudblockstorage=disk cfs=file-system cloudfilestorage=file-system chdfs=file-system gaap=network
vpc=network subnet=subnet clb=load-balancer cloudloadbalancer=load-balancer nat=nat-gateway natgateway=nat-gateway ccn=router cloudconnectnetwork=router directconnect=network vpn=vpn vpnconnection=vpn dnspod=dns privatedns=dns cdn=cdn ecdn=cdn edgeone=cdn globalapplicationacceleration=cdn
waf=firewall webapplicationfirewall=firewall cfw=firewall cloudfirewall=firewall ddos=ddos antiddos=ddos bastion=proxy bh=proxy cam=identity cloudaccessmanagement=identity kms=key ssl=certificate sslcertificates=certificate ssm=vault secretsmanager=vault sa=siem situationawareness=siem csip=siem
apigateway=api-gateway tsf=service-mesh tcm=service-mesh cloudmonitor=monitoring monitor=monitoring cls=logging cloudlogservice=logging apm=monitoring prometheus=monitoring grafana=dashboard cloudaudit=logging eventbridge=event-bus cloudnotification=notification sms=sms ses=email
tione=ml-model timl=ml-model hunyuan=llm hunyuanmodel=llm asr=ai-agent tts=ai-agent ocr=ai-agent faceid=ai-agent
coding=git-repo codingdevops=pipeline cloudstudio=cli iotexplorer=iot iothub=iot blockchain=blockchain trustsql=blockchain trtc=chat liveStreaming=stream cloudlive=stream vod=stream
`,
  huawei: `
ecs=vm elasticcloudserver=vm bms=server baremetalserver=server flexibleengine=vm autoscaling=vm as=vm
cce=k8s-cluster cloudcontainerengine=k8s-cluster cci=container cloudcontainerinstance=container swr=registry softwarerepositoryforcontainer=registry functiongraph=function fg=function asm=service-mesh
rds=database gaussdb=database gaussdbopengauss=database gaussdbmysql=database gaussdbnosql=document-db gaussdbinfluxdb=time-series geminidb=document-db ddsmongodb=document-db dds=document-db dcs=cache distributedcacheservice=cache css=search-index cloudsearchservice=search-index dws=data-warehouse datawarehouseservice=data-warehouse das=database drs=etl datareplication=etl ges=graph-db graphengineservice=graph-db
obs=bucket objectstorage=bucket evs=disk elasticvolumeservice=disk sfs=file-system scalablefileservice=file-system sfsturbo=file-system csbs=backup cloudserverbackup=backup vbs=backup cbr=backup cloudbackupandrecovery=backup
vpc=network virtualprivatecloud=network subnet=subnet elb=load-balancer elasticloadbalance=load-balancer nat=nat-gateway natgateway=nat-gateway eip=nat-gateway vpcep=peering vpcendpoint=peering cc=router cloudconnect=router directconnect=network vpn=vpn dns=dns cdn=cdn
waf=firewall webapplicationfirewall=firewall cfw=firewall cloudfirewall=firewall antiddos=ddos ddos=ddos hss=siem hostsecurityservice=siem sa=siem situationawareness=siem iam=identity identityandaccessmanagement=identity kms=key datawarehousekms=key csms=vault cloudsecretmanagement=vault scm=certificate ssl=certificate cph=proxy
apig=api-gateway apigateway=api-gateway roma=pipeline romaconnect=pipeline dms=queue distributedmessageservice=queue kafka=stream rabbitmq=queue rocketmq=queue eg=event-bus eventgrid=event-bus smn=notification simplemessagenotification=notification
ces=monitoring cloudeye=monitoring lts=logging logtankservice=logging aom=monitoring applicationoperationsmanagement=monitoring apm=monitoring cts=logging cloudtraceservice=logging config=report
modelarts=ml-model pangu=llm panguLLM=llm pangumodels=llm graph=graph-db ei=ai-agent enterpriseintelligence=ai-agent mrs=etl mapreduceservice=etl dli=etl dataartsstudio=etl dgc=etl cdm=etl cloudatadatamigration=etl dayu=data-catalog dataartsinsight=dashboard dataartsfabric=lakehouse
codearts=pipeline codehub=git-repo codeartsrepo=git-repo codeartspipeline=pipeline cloudbuild=pipeline cloudshell=cli iotda=iot iotdevice=iot iotdeviceaccess=iot blockchainservice=blockchain bcs=blockchain
`,
  cloudflare: `
workers=edge-function workersforplatforms=edge-function pages=static-site durableobjects=worker workflows=workflow queues=queue cron=scheduler croncriggers=scheduler cronTriggers=scheduler containers=container
r2=bucket d1=database kv=cache workerskv=cache hyperdrive=cache vectorize=vector-db analyticsengine=time-series images=bucket stream=stream calls=chat realtime=chat
dns=dns cdn=cdn cache=cdn loadbalancing=load-balancer loadbalancer=load-balancer argo=cdn argosmartrouting=cdn tieredcache=cdn spectrum=proxy magictransit=network magicwan=network magicnetworkmonitoring=monitoring magicfirewall=firewall tunnel=vpn cloudflaretunnel=vpn warp=vpn
waf=firewall ddosprotection=ddos ddos=ddos ratelimiting=rate-limiter botmanagement=firewall apishield=firewall apigateway=api-gateway turnstile=mfa pageshield=firewall
access=identity zerotrust=identity gateway=firewall cloudflareaccess=identity cloudflaregateway=firewall casb=siem dlp=siem browserisolation=browser emailsecurity=email areaone=email certificates=certificate ssl=certificate origincertificates=certificate secretsstore=vault
workersai=llm aigateway=proxy airagent=ai-agent autorag=search-index
analytics=dashboard logs=logging logpush=logging webanalytics=monitoring radar=report healthchecks=monitoring notifications=notification trace=monitoring
registrar=dns domains=dns emailrouting=email
`,
  digitalocean: `
droplet=vm droplets=vm dedicatedcpudroplet=vm kubernetes=k8s-cluster doks=k8s-cluster containerregistry=registry appplatform=container app=container functions=function
managedpostgresql=database postgresql=database managedmysql=database mysql=database managedredis=cache redis=cache managedvalkey=cache valkey=cache managedmongodb=document-db mongodb=document-db managedkafka=stream kafka=stream opensearch=search-index managedopensearch=search-index
spaces=bucket spacesobjectstorage=bucket volumes=disk volumeblockstorage=disk snapshots=backup backups=backup nfs=file-system
vpc=network loadbalancer=load-balancer loadbalancers=load-balancer reservedip=nat-gateway floatingip=nat-gateway firewall=firewall cloudfirewall=firewall dns=dns domains=dns cdn=cdn partnernetworkconnect=network
monitoring=monitoring uptime=monitoring alerts=alert insights=report logging=logging
genai=llm genaiplatform=llm gradient=llm gradientai=llm agents=ai-agent gpudroplet=vm
projects=admin teams=user-group apitokens=key sshkeys=key marketplace=registry
`,
  akamai: `
linode=vm linodes=vm computeinstance=vm dedicatedcpu=vm sharedcpu=vm gpu=vm lke=k8s-cluster linodekubernetesengine=k8s-cluster appplatform=container
managedmysql=database managedpostgresql=database manageddatabases=database objectstorage=bucket blockstorage=disk volumes=disk backups=backup
nodebalancer=load-balancer nodebalancers=load-balancer vpc=network vlan=network firewall=firewall cloudfirewall=firewall dns=dns domains=dns
cdn=cdn contentdeliverynetwork=cdn ion=cdn edgedns=dns globaltrafficmanagement=load-balancer gtm=load-balancer imagemanager=cdn
appsecurity=firewall appandapiprotector=firewall kona=firewall konasitedefender=firewall prolexic=ddos botmanager=firewall accountprotector=identity apisecurity=firewall bot=firewall
edgeworkers=edge-function edgekv=cache functions=edge-function cloudlet=edge-function cloudlets=edge-function
enterpriseapplicationaccess=identity eaa=identity secureinternetaccess=proxy sia=proxy guardicore=siem segmentation=siem
datastream=stream datastream2=stream traffic=monitoring mpulse=monitoring cloudmonitor=monitoring
cloudcomputing=cloud
`,
  hetzner: `
cloudserver=vm server=vm cx=vm cpx=vm ccx=vm dedicatedserver=server dedicated=server robot=server storagebox=file-system storage=file-system
volume=disk volumes=disk snapshot=backup backups=backup loadbalancer=load-balancer loadbalancers=load-balancer firewall=firewall floatingip=nat-gateway primaryip=nat-gateway network=network privatenetwork=network
objectstorage=bucket dns=dns placementgroup=az sshkeys=key certificates=certificate project=admin colocation=datacenter
`,
  ovh: `
publiccloud=cloud instance=vm instances=vm baremetal=server dedicatedserver=server vps=vm kubernetes=k8s-cluster managedkubernetes=k8s-cluster containerregistry=registry
databases=database managedpostgresql=database managedmysql=database managedmongodb=document-db managedredis=cache managedkafka=stream opensearch=search-index
objectstorage=bucket blockstorage=disk coldarchive=archive filestorage=file-system nas=file-system
loadbalancer=load-balancer privatenetwork=network vrack=network gateway=nat-gateway floatingip=nat-gateway dns=dns domains=dns cdn=cdn anticddos=ddos antiddos=ddos vpn=vpn
aiendpoints=llm aitraining=training aideploy=ml-model notebooks=notebook dataplatform=data-lake
iam=identity secretmanager=vault kms=key logs=logging metrics=monitoring
`,
  scaleway: `
instances=vm instance=vm elasticmetal=server baremetal=server dedibox=server kubernetes=k8s-cluster kapsule=k8s-cluster kosmos=k8s-cluster containerregistry=registry containers=container serverlesscontainers=container functions=function serverlessfunctions=function jobs=batch-job serverlessjobs=batch-job
managedpostgresql=database managedmysql=database databases=database managedmongodb=document-db redis=cache managedredis=cache serverlesssqldatabase=database opensearch=search-index
objectstorage=bucket blockstorage=disk filestorage=file-system glacier=archive
loadbalancer=load-balancer vpc=network privatenetworks=network publicgateway=nat-gateway flexibleip=nat-gateway dns=dns domains=dns edgeservices=cdn
iam=identity secretmanager=vault keymanager=key cockpit=monitoring observability=monitoring logs=logging
mnq=queue messagingandqueuing=queue natsserver=queue sqs=queue sns=notification transactionalemail=email tem=email iot=iot iothub=iot
generativeapis=llm inference=ml-model managedinference=ml-model gpuinstances=vm
`,
  heroku: `
dyno=container dynos=container webdyno=container workerdyno=worker oneoffdyno=batch-job scheduler=scheduler herokuscheduler=scheduler releasephase=pipeline pipelines=pipeline reviewapps=pipeline buildpacks=pipeline
postgres=database herokupostgres=database redis=cache herokuredis=cache kafka=stream apachekafkaonheroku=stream connect=etl herokuconnect=etl
addons=registry papertrail=logging logging=logging metrics=monitoring appmetrics=monitoring
router=load-balancer ssl=certificate acm=certificate appsecuritymanagement=certificate privatespaces=network shield=firewall dns=dns
herokuflow=workflow herokuteams=user-group herokuenterprise=admin herokucli=cli
`,
  vultr: `
cloudcompute=vm baremetal=server optimizedcloudcompute=vm gpu=vm kubernetes=k8s-cluster vke=k8s-cluster containerregistry=registry
managedpostgresql=database managedmysql=database managedredis=cache managedkafka=stream managedvalkey=cache managedmongodb=document-db
objectstorage=bucket blockstorage=disk backups=backup snapshots=backup loadbalancer=load-balancer vpc=network firewall=firewall reservedip=nat-gateway dns=dns cdn=cdn ddosprotection=ddos
serverlessinference=llm vultrinference=llm
`,
  kubernetes: `
cluster=k8s-cluster controlplane=k8s-cluster node=vm worker=worker namespace=subnet
pod=container deployment=container replicaset=container statefulset=container daemonset=container job=batch-job cronjob=scheduler
service=load-balancer ingress=api-gateway gateway=api-gateway httproute=api-gateway networkpolicy=firewall endpoints=network endpointslice=network ingressclass=api-gateway
configmap=file-system secret=vault serviceaccount=identity role=identity rolebinding=identity clusterrole=identity clusterrolebinding=identity
persistentvolume=disk persistentvolumeclaim=disk pv=disk pvc=disk storageclass=disk volume=disk csi=disk
hpa=scheduler horizontalpodautoscaler=scheduler vpa=scheduler verticalpodautoscaler=scheduler pdb=rate-limiter poddisruptionbudget=rate-limiter resourcequota=rate-limiter limitrange=rate-limiter
crd=component customresourcedefinition=component operator=worker controller=worker admissionwebhook=webhook webhook=webhook apiserver=api-gateway etcd=key scheduler=scheduler kubelet=worker kubeproxy=proxy coredns=dns
helm=registry helmchart=registry kustomize=pipeline argocd=pipeline flux=pipeline istio=service-mesh linkerd=service-mesh envoy=proxy sidecar=sidecar certmanager=certificate prometheus=monitoring grafana=dashboard
`,
  openshift: `
cluster=k8s-cluster route=api-gateway routes=api-gateway project=subnet deploymentconfig=container buildconfig=pipeline imagestream=registry build=pipeline s2i=pipeline sourcetoimage=pipeline
operatorhub=registry operator=worker pipelines=pipeline tekton=pipeline gitops=pipeline servicemesh=service-mesh serverless=function knative=function virtualization=vm kubevirt=vm
quay=registry acs=siem advancedclustersecurity=siem acm=admin advancedclustermanagement=admin odf=disk dataFoundation=disk loggingstack=logging monitoringstack=monitoring console=dashboard
`,
  vmware: `
vsphere=vm esxi=server vcenter=admin vm=vm vsan=disk nsx=network nsxt=network nsxalb=load-balancer avi=load-balancer vcloud=cloud vcloudavailability=backup vrealize=monitoring aria=monitoring ariaoperations=monitoring arialogs=logging ariaautomation=pipeline
tanzu=k8s-cluster tanzukubernetes=k8s-cluster tkg=k8s-cluster tanzuapplicationplatform=container tanzumissioncontrol=admin tanzuservicemesh=service-mesh harbor=registry
horizon=browser workspaceone=mobile vmwareworkspaceone=mobile carbonblack=siem workspacesecurity=siem sdwan=router velocloud=router sase=proxy
cloudonaws=cloud vmwarecloudonaws=cloud azurevmwaresolution=cloud avs=cloud googlecloudvmwareengine=cloud gcve=cloud
`,
  snowflake: `
warehouse=data-warehouse virtualwarehouse=data-warehouse database=database schema=database table=database stage=bucket externalstage=bucket snowpipe=etl snowpipestreaming=stream streams=stream tasks=scheduler dynamictable=etl dynamictables=etl
snowpark=notebook snowparkcontainerservices=container streamlit=browser notebooks=notebook nativeapps=registry marketplace=registry datasharing=peering share=peering listing=registry cleanrooms=lock
cortex=llm cortexai=llm cortexsearch=search-index cortexanalyst=ai-agent mlfunctions=ml-model featurestore=feature-store modelregistry=registry
iceberg=lakehouse icebergtables=lakehouse polaris=data-catalog horizon=data-catalog governance=lock masking=lock rowaccesspolicy=lock tags=data-catalog
alerts=alert resourcemonitor=monitoring eventtable=logging replication=backup timetravel=backup failsafe=backup
`,
  databricks: `
workspace=notebook cluster=etl clusters=etl jobs=batch-job workflows=workflow deltalivetables=pipeline dlt=pipeline lakeflow=pipeline lakeflowjobs=workflow lakeflowpipelines=pipeline structuredstreaming=stream autoloader=etl
sql=data-warehouse sqlwarehouse=data-warehouse databrickssql=data-warehouse notebook=notebook notebooks=notebook repos=git-repo
delta=lakehouse deltalake=lakehouse lakehouse=lakehouse unitycatalog=data-catalog catalog=data-catalog volumes=bucket dbfs=file-system
mlflow=ml-model modelserving=ml-model modelregistry=registry featurestore=feature-store featureengineering=feature-store vectorsearch=vector-db automl=ml-model
mosaicai=llm foundationmodels=llm agentbricks=ai-agent genie=ai-agent aibi=dashboard dashboards=dashboard lakeview=dashboard
cloudfetch=etl deltasharing=peering cleanrooms=lock lakehousemonitoring=monitoring marketplace=registry apps=browser databricksapps=browser lakebase=database
`,
};
