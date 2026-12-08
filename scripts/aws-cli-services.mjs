// AWS CLI v2 service command names, for the Codex prefixes in AWS 0.2.2.
//
// Factual inventory: the 457 service model directories of aws/aws-cli `v2`
// (awscli/botocore/data), listed through
// https://api.github.com/repos/aws/aws-cli/contents/awscli/botocore/data?ref=v2
// on 2026-12-08, in that order. Most CLI commands use the model name;
// `cliCommands` adds the commands the CLI names differently or adds itself. A
// name the installed CLI lacks is harmless: its prefix never matches.
export const serviceModels = `
abuse-signal accessanalyzer account-access-runtime account-access account acm-pca acm agent-discovery
agent-registry-control agent-registry agenttoolkit aiops amp amplify amplifybackend amplifygen3 amplifyuibuilder
apigateway apigatewaymanagementapi apigatewayv2 apiportal appconfig appconfigcloudextension appconfigdata appfabric
appflow appintegrations application-autoscaling application-insights application-signals applicationcostprofiler
appmesh appmonetization apprunner appstream appsync arc-region-switch arc-zonal-shift artifact assurance athena
auditmanager autoscaling-plans autoscaling b2bi backup-external backup-gateway backup backupsearch batch
bcm-dashboards bcm-data-exports bcm-pricing-calculator bcm-recommended-actions bedrock-agent-runtime bedrock-agent
bedrock-agentcore-control bedrock-agentcore bedrock-data-automation-runtime bedrock-data-automation bedrock-runtime
bedrock billing billingconductor braket budgets ce chatbot chime-sdk-identity chime-sdk-media-pipelines
chime-sdk-meetings chime-sdk-messaging chime-sdk-voice chime cleanrooms cleanroomsml cloud9 cloudcontrol
clouddirectory cloudextensions cloudformation cloudfront-keyvaluestore cloudfront cloudhsm cloudhsmv2 cloudsearch
cloudsearchdomain cloudtrail-data cloudtrail cloudwatch cloudwatchomni codeartifact codebuild codecatalyst
codecommit codeconnections codedeploy codeguru-reviewer codeguru-security codeguruprofiler codepipeline
codestar-connections codestar-notifications cognito-identity cognito-idp cognito-sync comprehend comprehendmedical
compute-optimizer-automation compute-optimizer config connect-contact-lens connect connectcampaigns
connectcampaignsv2 connectcases connecthealth connectparticipant connectscheduling context continuum
controlcatalog controltower cost-optimization-hub credentialbroker-control credentialbroker cur customer-profiles
databrew dataexchange datapipeline datasync datazone dax deadline detective devicefarm devops-agent devops-guru
directconnect discovery dlm dms docdb-elastic docdb drs ds-data ds dsql dynamodb dynamodbstreams ebs
ec2-instance-connect ec2 ecr-public ecr ecs efs eks-auth eks elasticache elasticbeanstalk elb-proxy elb elbv2
elementalinference emr-containers emr-serverless emr endusermessaging entityresolution es eventbridgev2 events evs
firehose fis fms forecast forecastquery frauddetector freetier fsx gamelift gameliftstreams geo-maps geo-places
geo-routes glacier globalaccelerator glue grafana greengrass greengrassv2 groundstation guardduty health
healthlake iam-toolbox iam identitystore imagebuilder importexport inspector-scan inspector inspector2
interconnect internetmonitor invoicing iot-data iot-jobs-data iot-managed-integrations iot iotdeviceadvisor
iotfleetwise iotsecuretunneling iotsitewise iotthingsgraph iottwinmaker iotwireless ivs-realtime ivs ivschat
kafka kafkaconnect kendra-ranking kendra keyspaces keyspacesstreams kinesis-video-archived-media
kinesis-video-media kinesis-video-signaling kinesis-video-webrtc-storage kinesis kinesisanalytics
kinesisanalyticsv2 kinesisvideo kms lakeformation lambda-core lambda-microvms lambda-web lambda launch-wizard
lex-models lex-runtime lexv2-models lexv2-runtime license-manager-linux-subscriptions
license-manager-user-subscriptions license-manager lightsail location logs lookoutequipment m2
machinelearning macie2 mailmanager managedblockchain-query managedblockchain marketplace-agreement
marketplace-catalog marketplace-deployment marketplace-discovery marketplace-entitlement marketplace-reporting
marketplacecommerceanalytics mediaconnect mediaconvert medialive mediapackage-vod mediapackage mediapackagev2
mediastore-data mediastore mediatailor medical-imaging memorydb meteringmarketplace mgh mgn
migration-hub-refactor-spaces migrationhub-config migrationhuborchestrator migrationhubstrategy mpa mq mturk
mwaa-serverless mwaa neptune-graph neptune neptunedata network-firewall network-security-manager
networkflowmonitor networkmanager networkmonitor notifications notificationscontacts nova-act oam
observabilityadmin odb omics opensearch opensearchmemory opensearchserverless organizations osis outposts
partnercentral-account partnercentral-analytics partnercentral-benefits partnercentral-channel
partnercentral-marketing partnercentral-revenue-measurement partnercentral-selling payment-cryptography-data
payment-cryptography payments pca-connector-ad pca-connector-scep pcs personalize-events personalize-runtime
personalize pi pinpoint-email pinpoint-sms-voice-v2 pinpoint-sms-voice pinpoint pipes polly pricing-plan-manager
pricing proton qapps qbusiness qconnect quicksight ram rbin rds-data rds redshift-data redshift-serverless
redshift rekognition repostspace resiliencehub resiliencehubv2 resource-explorer-2 resource-groups
resourcegroupstaggingapi rolesanywhere route53-recovery-cluster route53-recovery-control-config
route53-recovery-readiness route53 route53domains route53globalresolver route53profiles route53resolver
rtbfabric rum s3 s3control s3files s3outposts s3tables s3vectors sagemaker-a2i-runtime sagemaker-edge
sagemaker-featurestore-runtime sagemaker-gateway-runtime sagemaker-geospatial sagemaker-inference-router-runtime
sagemaker-metrics sagemaker-runtime sagemaker sagemakerjobruntime sagemakertrainingsessionruntime savingsplans
scheduler schemas sdb secretsmanager security-ir securityagent securityhub securitylake serverlessrepo
service-quotas servicecatalog-appregistry servicecatalog servicediscovery ses sesv2 shield signer-data signer
signin simpledbv2 snow-device-management snowball sns socialmessaging sqs ssm-contacts ssm-guiconnect
ssm-incidents ssm-quicksetup ssm-sap ssm sso-admin sso-oidc sso startups stepfunctions storagegateway sts
supplychain support-app support supportauthz sustainability swf synthetics taxsettings textract
timestream-influxdb timestream-query timestream-write transcribe transfer translate trustedadvisor uxc
verifiedpermissions voice-id vpc-lattice waf-regional waf wafv2 wellarchitected wickr wisdom workdocs workmail
workmailmessageflow workspaces-instances workspaces-thin-client workspaces-web workspaces xray
`.trim().split(/\s+/);

// `s3api` (the `s3` model), `deploy` (`codedeploy`) and `configservice`
// (`config`) are renamed; `s3` and `ddb` are CLI customizations.
export const cliCommands = ['configservice', 'ddb', 'deploy', 's3api'];

export const services = [...new Set([...serviceModels, ...cliCommands])].sort();
