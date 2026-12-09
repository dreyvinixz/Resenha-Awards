import type { Group } from 'three'

// Visible participants share one world transform with stage props.
export const avatarRoots = new Map<string, Group>()
