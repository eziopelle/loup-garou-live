import type { RoleDefinition, StepDefinition } from './definitions.js';
import { ALL_ROLES } from './roles/index.js';

export interface Registry {
  roles: Map<string, RoleDefinition>;
  steps: Map<string, { def: StepDefinition; roleId: string | null }>;
  role(id: string): RoleDefinition;
}

/** Le moteur ne connaît aucun rôle par son nom : il les charge depuis ce registre. */
export function createRegistry(roles: RoleDefinition[], systemSteps: StepDefinition[] = []): Registry {
  const roleMap = new Map<string, RoleDefinition>();
  const steps = new Map<string, { def: StepDefinition; roleId: string | null }>();
  const addStep = (def: StepDefinition, roleId: string | null) => {
    if (steps.has(def.id)) throw new Error(`Étape en double : ${def.id}`);
    steps.set(def.id, { def, roleId });
  };
  for (const r of roles) {
    if (roleMap.has(r.id)) throw new Error(`Rôle en double : ${r.id}`);
    roleMap.set(r.id, r);
    for (const st of r.steps ?? []) addStep(st, r.id);
    for (const st of r.reactionSteps ?? []) addStep(st, r.id);
  }
  for (const st of systemSteps) addStep(st, null);
  return {
    roles: roleMap,
    steps,
    role(id) {
      const r = roleMap.get(id);
      if (!r) throw new Error(`Rôle inconnu : ${id}`);
      return r;
    },
  };
}

export { ALL_ROLES };
