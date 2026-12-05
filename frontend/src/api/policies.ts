import { getJson } from './client';

export interface PasswordPolicy {
  minLength: number;
  maxLength: number;
}

export interface Policies {
  password: PasswordPolicy;
}

export function fetchPolicies(): Promise<Policies> {
  return getJson<Policies>('/api/policies');
}
