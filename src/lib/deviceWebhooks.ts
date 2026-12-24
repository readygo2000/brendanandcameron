export type WebhookMap = Record<string, string>;

function asStringRecord(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return value as Record<string, unknown>;
}

function getString(obj: Record<string, unknown>, key: string): string {
  const v = obj[key];
  return typeof v === "string" ? v : "";
}

/**
 * Devices have historically stored webhook URLs either:
 * - at state.webhookOn / state.webhookOff ... OR
 * - nested under state.webhooks.webhookOn / ...
 *
 * This normalizes both formats.
 */
export function getWebhooksFromState(state: unknown): WebhookMap {
  const root = asStringRecord(state);
  const nested = asStringRecord(root.webhooks);

  const source = Object.keys(nested).length > 0 ? nested : root;
  const map: WebhookMap = {};

  // Copy only known webhook keys
  const keys = [
    "webhookOn",
    "webhookOff",
    "webhookOpen",
    "webhookClose",
    "webhookRun",
    "webhook25",
    "webhook50",
    "webhook75",
    "webhook100",
  ];

  for (const k of keys) {
    const v = getString(source, k);
    if (v) map[k] = v;
  }

  return map;
}

export function getWebhookUrlForAction(state: unknown, actionType: string): string {
  const webhooks = getWebhooksFromState(state);

  switch (actionType) {
    case "on":
      return webhooks.webhookOn || webhooks.webhook100 || "";
    case "off":
      return webhooks.webhookOff || "";
    case "open":
      return webhooks.webhookOpen || "";
    case "close":
      return webhooks.webhookClose || "";
    case "run":
      return webhooks.webhookRun || "";
    case "25":
      return webhooks.webhook25 || "";
    case "50":
      return webhooks.webhook50 || "";
    case "75":
      return webhooks.webhook75 || "";
    case "100":
      return webhooks.webhook100 || "";
    default:
      return "";
  }
}
