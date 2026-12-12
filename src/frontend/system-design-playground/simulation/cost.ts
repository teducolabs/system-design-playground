// ============================================
// Rough monthly cost of a design, in USD.
//
// Generic on-demand list prices of the big clouds in 2026, rounded. They are not the price of any one product
// and they are not a quote: they exist so two designs can be compared ("the cache costs less than the extra
// database vCPUs it saves"). Fixed parts come from the node's size; usage parts are billed per request and
// use the traffic the node receives right now, extrapolated to a 30-day month.
// ============================================

import type { ComponentKindId, ParamValues } from '../catalog/types';

/** Seconds in a 30-day month */
export const SECONDS_PER_MONTH = 30 * 24 * 3600;

export const PRICES = {
  /** Virtual machine / container: per vCPU and per GB of RAM, per month */
  vcpuMonth: 25,
  ramGbMonth: 3.5,
  /** Managed database: compute costs this much more than a plain VM */
  managedDbFactor: 1.5,
  dbStorageGbMonth: 0.12,
  /** In-memory cache, per GB of memory per month */
  cacheGbMonth: 12,
  /** Load balancer: hourly charge plus per million requests */
  loadBalancerMonth: 20,
  loadBalancerPerMillion: 0.8,
  apiGatewayPerMillion: 3.5,
  /** CDN: requests plus egress, assuming ~50 KB per response */
  cdnPerMillion: 5,
  dnsZoneMonth: 0.5,
  dnsPerMillion: 0.4,
  /** Serverless: per million invocations and per GB-second */
  functionPerMillion: 0.2,
  functionGbSecond: 0.0000166667,
  /** Queue: send + receive + delete counted per message */
  queuePerMillionMessages: 1.2,
  pubSubPerMillion: 0.5,
  streamPartitionMonth: 15,
  /** Key-value database on demand: mixed reads and writes */
  keyValuePerMillion: 0.45,
  wideColumnNodeMonth: 300,
  searchNodeMonth: 250,
  analyticsSlotMonth: 50,
  /** Object storage: mixed GET and PUT */
  objectStoragePerMillion: 1.3,
} as const;

export interface CostUsage {
  /** Requests (or messages) reaching the node per second */
  inRps: number;
  /** Running instances of a server group */
  instances?: number;
}

export interface NodeCost {
  /** Part that depends only on the size of the node */
  fixed: number;
  /** Part billed per request at the current traffic */
  usage: number;
}

const perMillion = (rps: number, price: number) => ((rps * SECONDS_PER_MONTH) / 1e6) * price;
const machine = (p: ParamValues) => p.vcpu * PRICES.vcpuMonth + p.ramGb * PRICES.ramGbMonth;

export function nodeCost(kind: ComponentKindId, p: ParamValues, usage: CostUsage): NodeCost {
  const rps = Math.max(0, usage.inRps);
  switch (kind) {
    case 'trafficSource':
    case 'externalApi':
      // Clients are not yours to pay for; third-party APIs bill by their own contract
      return { fixed: 0, usage: 0 };
    case 'dns':
      return { fixed: PRICES.dnsZoneMonth, usage: perMillion(rps, PRICES.dnsPerMillion) };
    case 'cdn':
      return { fixed: 0, usage: perMillion(rps, PRICES.cdnPerMillion) };
    case 'loadBalancer':
      return { fixed: PRICES.loadBalancerMonth, usage: perMillion(rps, PRICES.loadBalancerPerMillion) };
    case 'apiGateway':
      return { fixed: 0, usage: perMillion(rps, PRICES.apiGatewayPerMillion) };
    case 'server':
    case 'worker':
      return { fixed: machine(p), usage: 0 };
    case 'serverGroup':
      return { fixed: machine(p) * Math.max(0, usage.instances ?? p.instances), usage: 0 };
    case 'serverlessFunction': {
      const gbSeconds = rps * SECONDS_PER_MONTH * (p.memoryMb / 1024) * (p.durationMs / 1000);
      return { fixed: 0, usage: perMillion(rps, PRICES.functionPerMillion) + gbSeconds * PRICES.functionGbSecond };
    }
    case 'relationalDb': {
      const instance = machine(p) * PRICES.managedDbFactor;
      return { fixed: instance * (1 + p.readReplicas) + p.storageGb * PRICES.dbStorageGbMonth, usage: 0 };
    }
    case 'documentDb':
      return { fixed: machine(p) * PRICES.managedDbFactor * p.shards, usage: 0 };
    case 'keyValueDb':
      return { fixed: 0, usage: perMillion(rps, PRICES.keyValuePerMillion) };
    case 'wideColumnDb':
      return { fixed: p.nodes * PRICES.wideColumnNodeMonth, usage: 0 };
    case 'cache':
      return { fixed: p.memoryGb * PRICES.cacheGbMonth, usage: 0 };
    case 'queue':
      return { fixed: 0, usage: perMillion(rps, PRICES.queuePerMillionMessages) };
    case 'pubSub':
      return { fixed: 0, usage: perMillion(rps, PRICES.pubSubPerMillion) };
    case 'eventStream':
      return { fixed: p.partitions * PRICES.streamPartitionMonth, usage: 0 };
    case 'objectStorage':
      return { fixed: 0, usage: perMillion(rps, PRICES.objectStoragePerMillion) };
    case 'searchEngine':
      return { fixed: p.nodes * PRICES.searchNodeMonth, usage: 0 };
    case 'analytics':
      return { fixed: p.maxConcurrentQueries * PRICES.analyticsSlotMonth, usage: 0 };
    default: {
      const unknownKind: never = kind;
      throw new Error(`No cost model for kind: ${unknownKind as string}`);
    }
  }
}

export const totalCost = (cost: NodeCost) => cost.fixed + cost.usage;
