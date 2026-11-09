import {centralMatches} from "./central";
import {centralSnapshot} from "./coverage";
export const origin="WEB";
export async function prepareSources(signal) {
  return {...await centralSnapshot(signal),lookup:centralMatches,source:"Base central"};
}
