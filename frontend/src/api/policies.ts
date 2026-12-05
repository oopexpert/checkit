import { getJson } from './client';

export interface PasswordPolicy {
  minLength: number;
  maxLength: number;
}

export interface Policies {
  username: { minLength: number; maxLength: number; pattern: string };
  password: PasswordPolicy;
}

export function fetchPolicies(): Promise<Policies> {
  return getJson<Policies>('/api/policies');
}
