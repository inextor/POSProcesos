export type SaleAgentAssignmentMode = 'CLIENT_OR_CREATOR' | 'ORDER_CREATOR' | 'NEVER';

export const SALE_AGENT_ASSIGNMENT_MODES: SaleAgentAssignmentMode[] = ['CLIENT_OR_CREATOR', 'ORDER_CREATOR', 'NEVER'];

export const SALE_AGENT_ASSIGNMENT_MODE_LABELS: Record<SaleAgentAssignmentMode, string> = {
	CLIENT_OR_CREATOR: 'Agente del cliente o creador',
	ORDER_CREATOR: 'Creador de la venta',
	NEVER: 'Nunca asignar automáticamente'
};

export const SALE_AGENT_ASSIGNMENT_MODE_DEFAULT: SaleAgentAssignmentMode = 'CLIENT_OR_CREATOR';

export function normalizeSaleAgentAssignmentMode(value: unknown): SaleAgentAssignmentMode {
	if (typeof value !== 'string') {
		return SALE_AGENT_ASSIGNMENT_MODE_DEFAULT;
	}
	const normalized = value.trim().toUpperCase();
	if (SALE_AGENT_ASSIGNMENT_MODES.includes(normalized as SaleAgentAssignmentMode)) {
		return normalized as SaleAgentAssignmentMode;
	}
	return SALE_AGENT_ASSIGNMENT_MODE_DEFAULT;
}

export function isSaleAgentAssignmentMode(value: unknown): value is SaleAgentAssignmentMode {
	return typeof value === 'string' && SALE_AGENT_ASSIGNMENT_MODES.includes(value as SaleAgentAssignmentMode);
}

export function resolveSaleAgentMode(prefs: { sale_agent_assignment_mode?: unknown } | null | undefined): SaleAgentAssignmentMode {
	if (!prefs) {
		return SALE_AGENT_ASSIGNMENT_MODE_DEFAULT;
	}
	return normalizeSaleAgentAssignmentMode((prefs as any).sale_agent_assignment_mode);
}
