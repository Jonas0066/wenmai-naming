// Test-only network tripwire inherited by Node build subprocesses.
const deny=()=>{throw new Error("INDEPENDENT_ACCEPTANCE_NETWORK_FORBIDDEN")};
globalThis.fetch=deny;
for(const name of ["node:http","node:https"]){const m=require(name);m.request=deny;m.get=deny;}
const net=require("node:net");net.connect=deny;net.createConnection=deny;
const tls=require("node:tls");tls.connect=deny;
