// What the pointer does on the sheet. bite, lamp and camera are the experiments on the Grow tab; a lamp is the pointer,
// or a real one the camera sees.
export type Tool = 'roots' | 'pan' | 'bite' | 'lamp' | 'camera'
export const isWild = (tool: Tool) => tool === 'bite' || tool === 'lamp' || tool === 'camera'
