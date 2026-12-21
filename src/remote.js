export const syncRemote = async () => {};
export const remoteInfo = () => null;
export const remoteOff = () => {};
export function remoteOn() { throw new Error('Use the local board or an SSH tunnel for approvals.'); }
