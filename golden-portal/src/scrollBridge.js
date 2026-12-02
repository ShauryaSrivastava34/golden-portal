export const scrollBridge = {
  progress: 0,
  velocity: 0,   // px/ms, smoothed, decays every frame
}

export const portalState = {
  hovered: false,
  revealed: false,   // permanently true once the secret is found
}