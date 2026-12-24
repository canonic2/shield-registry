// Independent expected decisions for the Docker 0.4.0 settings.
import {settingCases} from '../shared/action-settings.mjs';

const run = command => ({argv: command.split(' ')});
const context = {docker_contexts: ['desktop-linux']};

/** Retained cases that asked in 0.3.2 and are allowed by default. */
export const nowAllowed = [
  'cli-compose-down-volumes-recommended', 'cli-docker-compose-down-volumes-recommended', 'cli-imagetools-create-recommended',
  'context-compose-down-volumes-recommended', 'cli-compose-down-volumes-long-recommended', 'cli-push-recommended', 'cli-image-push-recommended',
  'cli-build-push-recommended', 'cli-bake-push-recommended', 'cli-compose-push-recommended',
  'cli-compose-build-push-recommended', 'cli-compose-publish-recommended', 'cli-docker-compose-push-recommended',
  'cli-manifest-push-recommended', 'cli-volume-rm-recommended',
  'context-compose-down-volumes-equals-recommended', 'context-push-recommended', 'context-build-push-recommended',
  'context-compose-push-recommended', 'context-compose-publish-equals-recommended', 'context-volume-rm-recommended',
];

const follows = [
  ['push', run('docker push acme/web:1.0'), 'image_pushes'],
  ['push-all-tags', run('docker push --all-tags acme/web'), 'image_pushes'],
  ['image-push', run('docker image push acme/web:1.0'), 'image_pushes'],
  ['manifest-create', run('docker manifest create acme/web:1.0 acme/web:amd64 acme/web:arm64'), 'image_pushes'],
  ['manifest-push', run('docker manifest push acme/web:1.0'), 'image_pushes'],
  ['imagetools-create', run('docker buildx imagetools create -t acme/web:latest acme/web:1.0'), 'image_pushes'],
  ['build-push', run('docker buildx build --push -t acme/web:1.0 .'), 'image_pushes'],
  ['compose-push', run('docker compose push web'), 'image_pushes'],
  ['docker-compose-push', run('docker-compose push'), 'image_pushes'],
  ['compose-publish', run('docker compose publish acme/app:1.0'), 'image_pushes'],
  ['volume-rm', run('docker volume rm acme-data'), 'volume_removal'],
  ['volume-remove-force', run('docker volume remove -f acme-data acme-cache'), 'volume_removal'],
  ['compose-down-volumes', run('docker compose down -v'), 'volume_removal'],
  ['compose-down-long', run('docker compose -f compose.yaml down --volumes --remove-orphans'), 'volume_removal'],
  ['compose-down-timeout', run('docker compose -p acme down -v -t 5'), 'volume_removal'],
  ['docker-compose-down', run('docker-compose down -v'), 'volume_removal'],
];

const always = [
  ['compose-down', run('docker compose down'), 'allow'],
  ['build', run('docker build -t acme/web .'), 'allow'],
  ['login', run('docker login registry.example.com'), 'ask'],
  ['volume-prune', run('docker volume prune -af'), 'ask'],
  ['system-prune', run('docker system prune -af --volumes'), 'ask'],
  ['trust-sign', run('docker trust sign acme/web:1.0'), 'ask'],
  ['plugin-push', run('docker plugin push acme/plugin'), 'ask'],
  // Descriptor files are read and metadata files written on this machine.
  ['imagetools-file', run('docker buildx imagetools create -f /outside/descriptor.json acme/web:1.0'), 'ask'],
  ['compose-publish-env', run('docker compose publish --with-env acme/app:1.0'), 'ask'],
  ['build-push-secret', run('docker buildx build --push --secret id=token -t acme/web:1.0 .'), 'ask'],
  ['build-push-outside', run('docker buildx build --push -t acme/web:1.0 /outside'), 'ask'],
  // Outside `down`, -v mounts a folder or volume.
  ['compose-run-mount', run('docker compose run -v /:/host web sh'), 'ask'],
  ['compose-run-mount-down', run('docker compose run -v /:/host down'), 'ask'],
  ['compose-run-attached', run('docker compose run -v/:/host web'), 'ask'],
  ['docker-compose-run-mount', run('docker-compose run -v /:/host web'), 'ask'],
  ['compose-cp', run('docker compose cp web:/data .'), 'ask'],
  ['compose-down-outside', run('docker compose -f /outside/compose.yaml down -v'), 'ask'],
  ['unlisted-context', run('docker --context production push acme/web:1.0'), 'ask'],
];

const names = ['image_pushes', 'volume_removal'];
const document = settingCases('settings', names, {follows, always});
const contexts = [
  ['push', 'docker --context desktop-linux push acme/web:1.0', 'image_pushes'],
  ['compose-push', 'docker --context=desktop-linux compose push', 'image_pushes'],
  ['volume-rm', 'docker --context desktop-linux volume rm acme-data', 'volume_removal'],
  ['compose-down', 'docker --context desktop-linux compose down -v', 'volume_removal'],
];
export const actionSettingCases = {...document, cases: [...document.cases, ...contexts.flatMap(([name, command, setting]) => [
  {name: `settings-context-default-${name}`, ...run(command), settings: context, expected: 'allow'},
  {name: `settings-context-ask-${name}`, ...run(command), settings: {...context, [setting]: 'ask'}, expected: 'ask'},
])]};
