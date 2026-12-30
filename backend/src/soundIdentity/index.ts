import {getEnv, requireDatabaseUrl} from '../config/env.js';
import {PrismaSoundIdentityRepository} from './PrismaSoundIdentityRepository.js';
import {SoundIdentityService} from './soundIdentity.service.js';

let cachedService: SoundIdentityService | null = null;

export function getSoundIdentityService(): SoundIdentityService {
  if (cachedService) {
    return cachedService;
  }
  const env = getEnv();
  requireDatabaseUrl(env);
  cachedService = new SoundIdentityService(new PrismaSoundIdentityRepository());
  return cachedService;
}

export function setSoundIdentityServiceForTests(service: SoundIdentityService | null): void {
  if (process.env.NODE_ENV !== 'test') {
    throw new Error('setSoundIdentityServiceForTests() só pode ser usado com NODE_ENV=test.');
  }
  cachedService = service;
}

export function resetSoundIdentityServiceForTests(): void {
  cachedService = null;
}
