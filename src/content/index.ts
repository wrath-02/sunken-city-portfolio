import signsJson from './signs.json'
import ui from './ui.json'
import vex from './vex.json'

/** Every word a visitor can read lives in the .json files next to this one. Change it there and
 *  it changes everywhere; a key that is missing or misspelt stops the build. README.md in this folder says what is where. */
export { signsJson as signs, ui, vex }

/** puts values into a text: fill('Eaten at {depth} metres', { depth: 40 }) */
export const fill = (text: string, values: Record<string, string | number>) => text.replace(/\{(\w+)\}/g, (all, k) => String(values[k] ?? all))

/** hull names count up from the one that was lost; each new submarine takes the next */
export const vesselName = (n: number) => signsJson.vessel.prefix + (signsJson.vessel.first - 1 + n)
export const LOST = vesselName(1)
