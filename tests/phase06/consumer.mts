import {createScheduler,type CompileRequest,type ScheduledResult,type SchedulerState} from '../../packages/compiler/index.mjs';
const request:CompileRequest={projectId:'test',revision:'1',entry:'main.ly',files:[{path:'main.ly',bytes:new Uint8Array(1)}],formats:['svg'],timeoutMs:1000,pointAndClick:false};
const scheduler=createScheduler({distURL:'/dist/',onState:(s:SchedulerState)=>void s.pendingBytes});
const scheduled:Promise<ScheduledResult>=scheduler.preview(request);
void scheduled;scheduler.suspend();scheduler.resume();scheduler.dispose();
const tuned=createScheduler({distURL:'/dist/',supersede:'adaptive',releaseModuleOnSuspend:false,retainModule:true});
const d=tuned.getDiagnostics();const n:number=d.workerStarts+d.moduleReuses+d.supersede.finish+(d.restartEstimateMs.reused??0);void n;void d.terminations['supersede'];tuned.dispose();
