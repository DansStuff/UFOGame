/**
 * Tunable values for the admin controls.
 */

/**
 * Wallets allowed to use the admin panel, lower-cased. The client only uses this to decide whether to show the
 * panel; the server checks every admin request's sender (`context.from`, set by the transport, not the client)
 * against it before acting.
 */
export const ADMIN_ADDRESSES: string[] = ['0x327f74101f930c76653fd11ac7c8ba3c8694678f']

/** Samples per probe are multiplied by this while an admin has double samples on. */
export const ADMIN_DOUBLE_SAMPLES_MULTIPLIER = 2

/** Most pretend players an admin can add to the crew count. */
export const ADMIN_MAX_EXTRA_PLAYERS = 10
