import type { GameEventDto, InventoryItemDto, PowerUpDto, RewardDto, SocketEvent, SocketEventPayloads } from '@sanmar/shared';

export type DemoNotice = SocketEvent<SocketEventPayloads['reward:unlocked']> & { type: 'reward:unlocked' };
export type CompetitiveDemo = { inventory: InventoryItemDto[]; powerUps: PowerUpDto[]; events: GameEventDto[]; rewards: RewardDto[]; notices: DemoNotice[] };
/** Local-only examples, not a server API or a socket implementation. */
export interface CompetitiveDemoSource { load(): Promise<CompetitiveDemo> }
export class MockCompetitiveSource implements CompetitiveDemoSource {
 async load(): Promise<CompetitiveDemo> {
  const reward: RewardDto = {rewardId:'demo-badge',kind:'badge',status:'claimable',powerUpKind:null,amount:null,claimableAt:null,claimedAt:null};
  return {
   inventory:[{powerUpId:'demo-shield',kind:'shield',quantity:2,usesRemaining:1,cooldownEndsAt:null}],
   powerUps:[{powerUpId:'demo-shield',kind:'shield',name:'Perisai contoh',description:'Contoh tampilan power-up; efek belum tersedia.',category:'defensive',durationMs:5000,cooldownMs:30000,usageLimit:1}],
   events:[{eventId:'demo-event',slug:'demo-event',title:'Tantangan menara contoh',kind:'competitive',rulesetId:'standard',startsAt:'2030-01-01T00:00:00.000Z',endsAt:'2030-01-02T00:00:00.000Z',modifiers:[],rewards:[reward]}],
   rewards:[reward],
   notices:[{eventId:'demo-notice',type:'reward:unlocked',apiVersion:1,occurredAt:'2030-01-01T00:00:00.000Z',data:{rewardId:reward.rewardId}}]
  };
 }
}
