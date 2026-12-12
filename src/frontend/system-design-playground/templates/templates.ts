// ============================================
// Sample architectures: prebuilt diagram + load profile + timed incidents + lesson.
// Each template is designed to surface a specific problem when run, then suggest a fix.
// Nodes reference the catalog by componentId; overrides are chosen so the lesson plays out within the duration.
// ============================================

import type { LoadProfileId, ScriptedAction, ZoneId } from '../simulation/types';
import type { EdgeParams } from '../catalog/edgeParams';

export type TemplateTier = 'small' | 'startup' | 'scale-up';

export interface TemplateNode {
  id: string;
  componentId: string;
  label?: string;
  x: number;
  y: number;
  params?: Record<string, number>;
  zone?: ZoneId;
}

export interface TemplateEdge extends Partial<EdgeParams> {
  source: string;
  target: string;
}

export interface ArchitectureTemplate {
  id: string;
  title: string;
  tier: TemplateTier;
  /** One sentence: what the architecture consists of */
  description: string;
  /** What will happen and where to look */
  watch: string[];
  /** Suggested changes to fix it, for the user to try */
  tryNext: string[];
  /** Recommended run duration to see the full lesson (simulated seconds) */
  durationSec: number;
  loadProfile: LoadProfileId;
  script?: ScriptedAction[];
  nodes: TemplateNode[];
  edges: TemplateEdge[];
}

// Left → right layout
const col = (i: number) => i * 320;
const row = (i: number) => i * 280;

export const TEMPLATES: ArchitectureTemplate[] = [
  {
    id: 'side-project',
    title: 'Side project',
    tier: 'small',
    description: 'One small Node.js server with an embedded SQLite database.',
    watch: [
      'The morning ramp pushes traffic past what one vCPU can serve at around the 80 s mark.',
      'The queue fills, latency climbs into seconds, and queued requests eat memory until the process runs out of RAM and crashes.',
    ],
    tryNext: ['Give the server more vCPU or RAM, or swap it for a server group so it can scale out.'],
    durationSec: 150,
    loadProfile: 'morningRamp',
    nodes: [
      { id: 'users', componentId: 'web-browser', label: 'Visitors', x: col(0), y: row(0), params: { users: 600, requestsPerSecond: 80 } },
      {
        id: 'app',
        componentId: 'nodejs',
        label: 'App server',
        x: col(1),
        y: row(0),
        params: { vcpu: 1, cpuMsPerRequest: 12, ramGb: 1, baseMemoryMb: 256, memoryMbPerRequest: 4, maxQueued: 2000, autoRestartSec: 15 },
      },
      { id: 'db', componentId: 'sqlite', label: 'SQLite', x: col(2), y: row(0) },
    ],
    edges: [
      { source: 'users', target: 'app', latencyMs: 30 },
      { source: 'app', target: 'db' },
    ],
  },
  {
    id: 'small-startup',
    title: 'Small startup',
    tier: 'startup',
    description: 'Nginx in front of two app servers sharing one PostgreSQL database.',
    watch: [
      'The app tier has headroom, but every request also runs a query on the single database.',
      'As traffic ramps, PostgreSQL hits 100% CPU first: queries queue, latency jumps, and once its connection limit is reached it starts rejecting.',
    ],
    tryNext: ['Add a read replica or more vCPU to the database.', 'Put a cache between the app servers and the database.'],
    durationSec: 150,
    loadProfile: 'morningRamp',
    nodes: [
      { id: 'users', componentId: 'users', label: 'Customers', x: col(0), y: row(0.5), params: { users: 1500, requestsPerSecond: 180 } },
      { id: 'lb', componentId: 'nginx', label: 'Nginx', x: col(1), y: row(0.5) },
      { id: 'app1', componentId: 'nodejs', label: 'App server 1', x: col(2), y: row(0) },
      { id: 'app2', componentId: 'nodejs', label: 'App server 2', x: col(2), y: row(1) },
      { id: 'db', componentId: 'postgresql', label: 'PostgreSQL', x: col(3), y: row(0.5), params: { vcpu: 2, queryMs: 8 } },
    ],
    edges: [
      { source: 'users', target: 'lb', latencyMs: 30 },
      { source: 'lb', target: 'app1' },
      { source: 'lb', target: 'app2' },
      { source: 'app1', target: 'db', latencyMs: 1 },
      { source: 'app2', target: 'db', latencyMs: 1 },
    ],
  },
  {
    id: 'cached-web-app',
    title: 'Cached web app',
    tier: 'startup',
    description: 'An ALB, three EC2 servers using ElastiCache (cache-aside), and a small RDS PostgreSQL behind it.',
    watch: [
      'With a 90% hit ratio the database only sees one request in ten and sits nearly idle.',
      'At 60 s the cache is flushed: every read falls through to RDS, which saturates and starts rejecting connections.',
      'The cache warms back up over the next half minute and the database recovers on its own.',
    ],
    tryNext: ['Size the database for a cold cache, not a warm one.', 'Add a read replica to absorb cache misses.'],
    durationSec: 150,
    loadProfile: 'baseline',
    script: [{ at: 60, type: 'flushCache', nodeId: 'cache', label: 'ElastiCache flushed — cache is cold' }],
    nodes: [
      { id: 'users', componentId: 'users', label: 'Users', x: col(0), y: row(1), params: { users: 2000, requestsPerSecond: 300 } },
      { id: 'alb', componentId: 'aws-alb', label: 'ALB', x: col(1), y: row(1) },
      { id: 'web1', componentId: 'aws-ec2', label: 'Web 1', x: col(2), y: row(0), params: { vcpu: 2, cpuMsPerRequest: 10 } },
      { id: 'web2', componentId: 'aws-ec2', label: 'Web 2', x: col(2), y: row(1), params: { vcpu: 2, cpuMsPerRequest: 10 } },
      { id: 'web3', componentId: 'aws-ec2', label: 'Web 3', x: col(2), y: row(2), params: { vcpu: 2, cpuMsPerRequest: 10 } },
      { id: 'cache', componentId: 'aws-elasticache', label: 'ElastiCache', x: col(3), y: row(0.5), params: { hitRatio: 0.9 } },
      { id: 'db', componentId: 'aws-rds', label: 'RDS PostgreSQL', x: col(3), y: row(1.5), params: { vcpu: 1, queryMs: 5, maxConnections: 100 } },
    ],
    edges: [
      { source: 'users', target: 'alb', latencyMs: 30 },
      { source: 'alb', target: 'web1' },
      { source: 'alb', target: 'web2' },
      { source: 'alb', target: 'web3' },
      { source: 'web1', target: 'cache', latencyMs: 1 },
      { source: 'web2', target: 'cache', latencyMs: 1 },
      { source: 'web3', target: 'cache', latencyMs: 1 },
      { source: 'web1', target: 'db', latencyMs: 1 },
      { source: 'web2', target: 'db', latencyMs: 1 },
      { source: 'web3', target: 'db', latencyMs: 1 },
    ],
  },
  {
    id: 'read-heavy-multi-az',
    title: 'Read-heavy across two zones',
    tier: 'scale-up',
    description: 'CloudFront, an ALB and one auto-scaling group per availability zone, reading from Aurora with replicas.',
    watch: [
      'Each zone runs at about 75% CPU, which feels comfortable.',
      'At 40 s zone A goes down. The ALB sends everything to zone B, which is now far over capacity and queues while new instances take a minute to boot.',
      'Once the new instances are ready, latency falls back; zone A returns at 120 s and the group later scales back in.',
    ],
    tryNext: ['Lower the scale-out threshold or raise min instances so one zone can carry the full load (N+1).', 'Shorten instance start time with smaller images or warm pools.'],
    durationSec: 180,
    loadProfile: 'baseline',
    script: [
      { at: 40, type: 'failZone', zone: 'a', label: 'Availability zone A outage' },
      { at: 120, type: 'restoreZone', zone: 'a', label: 'Availability zone A restored' },
    ],
    nodes: [
      { id: 'users', componentId: 'users', label: 'Readers', x: col(0), y: row(1), params: { users: 5000, requestsPerSecond: 1000 } },
      { id: 'cdn', componentId: 'aws-cloudfront', label: 'CloudFront', x: col(1), y: row(1), params: { cacheHitRatio: 0.7 } },
      { id: 'alb', componentId: 'aws-alb', label: 'ALB', x: col(2), y: row(1) },
      {
        id: 'asg-a',
        componentId: 'aws-ec2-auto-scaling',
        label: 'App servers (zone A)',
        x: col(3),
        y: row(0.5),
        zone: 'a',
        params: { instances: 2, minInstances: 2, maxInstances: 8, scaleOutCpuPct: 80, instanceStartSec: 60 },
      },
      {
        id: 'asg-b',
        componentId: 'aws-ec2-auto-scaling',
        label: 'App servers (zone B)',
        x: col(3),
        y: row(1.5),
        zone: 'b',
        params: { instances: 2, minInstances: 2, maxInstances: 8, scaleOutCpuPct: 80, instanceStartSec: 60 },
      },
      { id: 'db', componentId: 'aws-aurora', label: 'Aurora (2 replicas)', x: col(4), y: row(1), params: { vcpu: 4, queryMs: 4, readReplicas: 2, maxConnections: 2000 } },
    ],
    edges: [
      { source: 'users', target: 'cdn', latencyMs: 20 },
      { source: 'cdn', target: 'alb', latencyMs: 20 },
      { source: 'alb', target: 'asg-a' },
      { source: 'alb', target: 'asg-b' },
      { source: 'asg-a', target: 'db', latencyMs: 1 },
      { source: 'asg-b', target: 'db', latencyMs: 1 },
    ],
  },
  {
    id: 'async-pipeline',
    title: 'Async pipeline',
    tier: 'scale-up',
    description: 'API Gateway and Lambda accept orders, SQS buffers them, and workers write to DynamoDB.',
    watch: [
      'At 20 s a flash crowd sends five times the traffic for 30 s.',
      'The API stays fast: Lambda only publishes to SQS. The backlog absorbs the spike instead.',
      'Workers drain the queue at their own pace; check how long the backlog takes to reach zero after the spike ends.',
    ],
    tryNext: ['Add workers or concurrency to shorten the drain time.', 'Compare: connect Lambda straight to DynamoDB and run the same spike.'],
    durationSec: 120,
    loadProfile: 'flashCrowd',
    nodes: [
      { id: 'users', componentId: 'android-app', label: 'Mobile clients', x: col(0), y: row(0), params: { users: 3000, requestsPerSecond: 150 } },
      { id: 'gw', componentId: 'aws-api-gateway', label: 'API Gateway', x: col(1), y: row(0) },
      { id: 'fn', componentId: 'aws-lambda', label: 'Order intake', x: col(2), y: row(0), params: { durationMs: 30 } },
      { id: 'queue', componentId: 'aws-sqs', label: 'SQS orders', x: col(3), y: row(0) },
      { id: 'workers', componentId: 'celery-workers', label: 'Order workers', x: col(4), y: row(0), params: { vcpu: 8, cpuMsPerRequest: 20, concurrency: 50 } },
      { id: 'ddb', componentId: 'aws-dynamodb', label: 'DynamoDB', x: col(5), y: row(0) },
    ],
    edges: [
      { source: 'users', target: 'gw', latencyMs: 40 },
      { source: 'gw', target: 'fn' },
      { source: 'fn', target: 'queue' },
      { source: 'queue', target: 'workers' },
      { source: 'workers', target: 'ddb' },
    ],
  },
  {
    id: 'event-driven-microservices',
    title: 'Event-driven microservices',
    tier: 'scale-up',
    description: 'An orders service on EKS publishes to Kafka; an inventory service and a search indexer consume independently.',
    watch: [
      'Each consumer reads the full stream at its own speed, so one slow consumer does not slow the other.',
      'At 45 s the search indexer is killed: its consumer lag grows while inventory keeps up and orders keep succeeding.',
      'At 80 s it comes back and works through the lag.',
    ],
    tryNext: ['Make the indexer slower than the stream and watch the lag grow without bound.', 'Add partitions or workers to speed up catch-up.'],
    durationSec: 150,
    loadProfile: 'baseline',
    script: [
      { at: 45, type: 'kill', nodeId: 'indexer', label: 'Search indexer crashed' },
      { at: 80, type: 'restore', nodeId: 'indexer', label: 'Search indexer restarted' },
    ],
    nodes: [
      { id: 'users', componentId: 'users', label: 'Shoppers', x: col(0), y: row(1), params: { users: 2000, requestsPerSecond: 250 } },
      { id: 'alb', componentId: 'aws-alb', label: 'ALB', x: col(1), y: row(1) },
      { id: 'orders', componentId: 'aws-eks', label: 'Orders service', x: col(2), y: row(1), params: { instances: 4, minInstances: 4 } },
      { id: 'kafka', componentId: 'aws-msk', label: 'Kafka (MSK)', x: col(3), y: row(1) },
      { id: 'inventory', componentId: 'aws-eks', label: 'Inventory service', x: col(4), y: row(0.4), params: { instances: 4, minInstances: 4 } },
      { id: 'indexer', componentId: 'celery-workers', label: 'Search indexer', x: col(4), y: row(1.6), params: { vcpu: 4, cpuMsPerRequest: 10, concurrency: 40 } },
      { id: 'pg', componentId: 'postgresql', label: 'Inventory DB', x: col(5), y: row(0.4) },
      { id: 'search', componentId: 'aws-opensearch', label: 'OpenSearch', x: col(5), y: row(1.6) },
      { id: 'ordersdb', componentId: 'aws-aurora', label: 'Orders DB', x: col(3), y: row(2.2) },
    ],
    edges: [
      { source: 'users', target: 'alb', latencyMs: 30 },
      { source: 'alb', target: 'orders' },
      { source: 'orders', target: 'ordersdb', latencyMs: 1 },
      { source: 'orders', target: 'kafka', latencyMs: 1 },
      { source: 'kafka', target: 'inventory' },
      { source: 'kafka', target: 'indexer' },
      { source: 'inventory', target: 'pg', latencyMs: 1 },
      { source: 'indexer', target: 'search', latencyMs: 1 },
    ],
  },
  {
    id: 'serverless-edge',
    title: 'Serverless edge',
    tier: 'startup',
    description: 'Vercel Functions read through Upstash Redis and fall back to a Neon Postgres database.',
    watch: [
      'Functions scale out instantly when the flash crowd hits at 20 s; a few requests pay a cold start.',
      'The database does not scale with them: cache misses grow five-fold, Neon saturates and hits its connection limit.',
    ],
    tryNext: ['Raise the cache hit ratio or Neon vCPU.', 'Cap function concurrency so the database is protected and excess requests fail fast instead.'],
    durationSec: 90,
    loadProfile: 'flashCrowd',
    nodes: [
      { id: 'users', componentId: 'web-browser', label: 'Visitors', x: col(0), y: row(0.5), params: { users: 5000, requestsPerSecond: 400 } },
      { id: 'fn', componentId: 'vercel-functions', label: 'API routes', x: col(1), y: row(0.5) },
      { id: 'redis', componentId: 'upstash-redis', label: 'Upstash Redis', x: col(2), y: row(0), params: { hitRatio: 0.8 } },
      { id: 'db', componentId: 'neon', label: 'Neon Postgres', x: col(2), y: row(1), params: { vcpu: 2, queryMs: 5, maxConnections: 100 } },
    ],
    edges: [
      { source: 'users', target: 'fn', latencyMs: 25 },
      { source: 'fn', target: 'redis', latencyMs: 5 },
      { source: 'fn', target: 'db', latencyMs: 5 },
    ],
  },
  {
    id: 'rate-limited-api',
    title: 'Rate-limited public API',
    tier: 'startup',
    description: 'Cloudflare CDN, an API gateway with a rate limit, autoscaling Cloud Run, and Cloud SQL.',
    watch: [
      'Half of the traffic is served from the CDN; the gateway sees the rest.',
      'During the ramp and the 4× spike the gateway starts returning 429s once it passes 400 req/s, protecting Cloud Run and the database.',
      'Compare the error rate with the backend CPU: the backend stays healthy while clients see errors.',
    ],
    tryNext: ['Raise the rate limit and watch whether Cloud Run and Cloud SQL keep up.', 'Increase the CDN hit ratio to shrink what reaches the gateway.'],
    durationSec: 120,
    loadProfile: 'rampThenSpike',
    nodes: [
      { id: 'users', componentId: 'partner-api-clients', label: 'API clients', x: col(0), y: row(0), params: { users: 5000, requestsPerSecond: 400, timeoutMs: 10000 } },
      { id: 'cdn', componentId: 'cloudflare-cdn', label: 'Cloudflare', x: col(1), y: row(0), params: { cacheHitRatio: 0.5 } },
      { id: 'gw', componentId: 'gcp-apigee', label: 'API gateway', x: col(2), y: row(0), params: { rateLimitPerSecond: 400 } },
      { id: 'run', componentId: 'gcp-cloud-run', label: 'Cloud Run', x: col(3), y: row(0), params: { instances: 3, minInstances: 1, maxInstances: 20 } },
      { id: 'sql', componentId: 'gcp-cloud-sql', label: 'Cloud SQL', x: col(4), y: row(0) },
    ],
    edges: [
      { source: 'users', target: 'cdn', latencyMs: 30 },
      { source: 'cdn', target: 'gw', latencyMs: 15 },
      { source: 'gw', target: 'run' },
      { source: 'run', target: 'sql', latencyMs: 1 },
    ],
  },
  {
    id: 'slow-dependency',
    title: 'Slow payment provider',
    tier: 'startup',
    description: 'Checkout servers call Stripe synchronously on every request before writing the order to PostgreSQL.',
    watch: [
      'At 30 s Stripe slows down by 2 seconds. Nothing in your own system changed.',
      'Requests now wait on Stripe while holding memory. Checkout 1 (2 GB) runs out of RAM and crashes first.',
      'Its traffic moves to Checkout 2, which then crashes too. Restarts crash again while Stripe is slow; everything recovers after Stripe does at 90 s.',
    ],
    tryNext: ['Lower memory per request or add RAM.', 'Move the payment call behind a queue so checkout does not hold a request open.'],
    durationSec: 150,
    loadProfile: 'baseline',
    script: [
      { at: 30, type: 'addLatency', nodeId: 'stripe', ms: 2000, label: 'Stripe latency +2 s' },
      { at: 90, type: 'clearLatency', nodeId: 'stripe', label: 'Stripe latency back to normal' },
    ],
    nodes: [
      { id: 'users', componentId: 'users', label: 'Shoppers', x: col(0), y: row(0.5), params: { users: 1000, requestsPerSecond: 60 } },
      { id: 'lb', componentId: 'aws-alb', label: 'Load balancer', x: col(1), y: row(0.5) },
      {
        id: 'checkout1',
        componentId: 'spring-boot',
        label: 'Checkout 1',
        x: col(2),
        y: row(0),
        params: { vcpu: 2, ramGb: 2, baseMemoryMb: 512, memoryMbPerRequest: 40, autoRestartSec: 20 },
      },
      {
        id: 'checkout2',
        componentId: 'spring-boot',
        label: 'Checkout 2',
        x: col(2),
        y: row(1),
        params: { vcpu: 2, ramGb: 4, baseMemoryMb: 512, memoryMbPerRequest: 40, autoRestartSec: 20 },
      },
      { id: 'stripe', componentId: 'stripe', label: 'Stripe', x: col(3), y: row(0), params: { rateLimitPerSecond: 200 } },
      { id: 'db', componentId: 'postgresql', label: 'Orders DB', x: col(3), y: row(1) },
    ],
    edges: [
      { source: 'users', target: 'lb', latencyMs: 30 },
      { source: 'lb', target: 'checkout1' },
      { source: 'lb', target: 'checkout2' },
      { source: 'checkout1', target: 'stripe', latencyMs: 20 },
      { source: 'checkout2', target: 'stripe', latencyMs: 20 },
      { source: 'checkout1', target: 'db', latencyMs: 1 },
      { source: 'checkout2', target: 'db', latencyMs: 1 },
    ],
  },
  {
    id: 'tedushop',
    title: 'TeduShop: first bottleneck',
    tier: 'startup',
    description:
      'The TEDU-70 lab stack: Nginx in front of two .NET APIs reading through Redis into PostgreSQL, plus a checkout API that writes orders and hands them to a worker through RabbitMQ.',
    watch: [
      'Estimate before you run: two APIs × 2 vCPU × 1000 ms ÷ 8 ms per request ≈ 500 req/s of browse capacity. The morning ramp ends at 150% of 400 = 600 req/s.',
      'Around 100 s the two product APIs hit 100% CPU first, while PostgreSQL stays well below its limit: Redis absorbs 85% of reads.',
      'Requests queue in the APIs, latency climbs, and once the queues are full the APIs start rejecting. Checkout keeps working because it has its own API.',
    ],
    tryNext: [
      'Add a third product API (duplicate one with Ctrl+D): the errors go away. Which node is now closest to its limit?',
      'With three APIs, lower the Redis hit ratio to 0.3: now PostgreSQL is the bottleneck, so size the database for cache misses.',
      'Press Flush cache on Redis while it runs and see how close PostgreSQL comes to its limit.',
    ],
    durationSec: 150,
    loadProfile: 'morningRamp',
    nodes: [
      { id: 'shoppers', componentId: 'web-browser', label: 'Shoppers (browse)', x: col(0), y: row(0.5), params: { users: 3000, requestsPerSecond: 400 } },
      { id: 'nginx', componentId: 'nginx', label: 'Nginx', x: col(1), y: row(0.5) },
      { id: 'api1', componentId: 'dotnet-kestrel', label: 'TeduShop.Api 1', x: col(2), y: row(0), params: { vcpu: 2, cpuMsPerRequest: 8, ramGb: 2, maxQueued: 500 } },
      { id: 'api2', componentId: 'dotnet-kestrel', label: 'TeduShop.Api 2', x: col(2), y: row(1), params: { vcpu: 2, cpuMsPerRequest: 8, ramGb: 2, maxQueued: 500 } },
      { id: 'redis', componentId: 'redis', label: 'Redis', x: col(3), y: row(0), params: { hitRatio: 0.85 } },
      { id: 'pg', componentId: 'postgresql', label: 'PostgreSQL', x: col(4), y: row(1), params: { vcpu: 2, queryMs: 4, maxConnections: 100 } },
      { id: 'buyers', componentId: 'web-browser', label: 'Shoppers (checkout)', x: col(0), y: row(2), params: { users: 300, requestsPerSecond: 40 } },
      { id: 'checkout', componentId: 'dotnet-kestrel', label: 'Checkout API', x: col(2), y: row(2), params: { vcpu: 2, cpuMsPerRequest: 15, ramGb: 2 } },
      { id: 'rabbit', componentId: 'rabbitmq', label: 'RabbitMQ orders', x: col(3), y: row(2) },
      { id: 'worker', componentId: 'worker', label: 'TeduShop.Worker', x: col(4), y: row(2), params: { vcpu: 2, cpuMsPerRequest: 20, concurrency: 10 } },
    ],
    edges: [
      { source: 'shoppers', target: 'nginx', latencyMs: 30 },
      { source: 'nginx', target: 'api1' },
      { source: 'nginx', target: 'api2' },
      { source: 'api1', target: 'redis', latencyMs: 1 },
      { source: 'api2', target: 'redis', latencyMs: 1 },
      { source: 'api1', target: 'pg', latencyMs: 1 },
      { source: 'api2', target: 'pg', latencyMs: 1 },
      { source: 'buyers', target: 'checkout', latencyMs: 30 },
      { source: 'checkout', target: 'pg', latencyMs: 1 },
      { source: 'checkout', target: 'rabbit', latencyMs: 1 },
      { source: 'rabbit', target: 'worker' },
      { source: 'worker', target: 'pg', latencyMs: 1 },
    ],
  },
  {
    id: 'flash-sale',
    title: 'Flash sale checkout',
    tier: 'scale-up',
    description:
      'A flash sale on an autoscaling checkout API: stock is read from Redis, orders go through RabbitMQ to workers that write to PostgreSQL. The API keeps a short request queue.',
    watch: [
      'At 20 s five times the usual traffic arrives for 30 s, far more than the three API instances can serve.',
      'Autoscaling starts at once, but new instances need 45 s to boot, so they are ready only after the sale is over.',
      'The short queue sheds the excess quickly (errors, not crashes): latency stays bounded and PostgreSQL never overloads, because orders wait in RabbitMQ and the workers drain the backlog after the spike.',
    ],
    tryNext: [
      'Pre-scale before the sale: raise min instances to 6 and run again.',
      'Raise Max queued to 5000: fewer rejections at first, but watch latency and memory until instances crash.',
      'Give the order workers 6 vCPU instead of 8: shoppers see the same sale, but the backlog takes much longer to drain (orders confirmed later, none lost).',
    ],
    durationSec: 120,
    loadProfile: 'flashCrowd',
    nodes: [
      { id: 'shoppers', componentId: 'android-app', label: 'Shoppers', x: col(0), y: row(0.5), params: { users: 20000, requestsPerSecond: 200, timeoutMs: 10000 } },
      { id: 'nginx', componentId: 'nginx', label: 'Nginx', x: col(1), y: row(0.5) },
      {
        id: 'api',
        componentId: 'kubernetes',
        label: 'Checkout API',
        x: col(2),
        y: row(0.5),
        params: { instances: 3, minInstances: 3, maxInstances: 10, scaleOutCpuPct: 70, instanceStartSec: 45, vcpu: 2, cpuMsPerRequest: 10, maxQueued: 200 },
      },
      { id: 'redis', componentId: 'redis', label: 'Redis (stock)', x: col(3), y: row(0), params: { hitRatio: 0.95 } },
      { id: 'pg', componentId: 'postgresql', label: 'PostgreSQL', x: col(4), y: row(1), params: { vcpu: 4, queryMs: 4, maxConnections: 200 } },
      { id: 'rabbit', componentId: 'rabbitmq', label: 'RabbitMQ orders', x: col(3), y: row(1) },
      { id: 'workers', componentId: 'worker', label: 'Order workers', x: col(4), y: row(2), params: { vcpu: 8, cpuMsPerRequest: 20, concurrency: 40 } },
    ],
    edges: [
      { source: 'shoppers', target: 'nginx', latencyMs: 40 },
      { source: 'nginx', target: 'api' },
      { source: 'api', target: 'redis', latencyMs: 1 },
      { source: 'api', target: 'pg', latencyMs: 1 },
      { source: 'api', target: 'rabbit', latencyMs: 1 },
      { source: 'rabbit', target: 'workers' },
      { source: 'workers', target: 'pg', latencyMs: 1 },
    ],
  },
  {
    id: 'retry-storm',
    title: 'Retry storm',
    tier: 'startup',
    description:
      'An order API calls an inventory service with a 300 ms timeout and 3 retries, the default many HTTP clients ship with. Inventory reads from PostgreSQL. Select the API → Inventory connection to see its policy.',
    watch: [
      'At 30 s Inventory slows down by 400 ms (a bad deploy, a GC pause). Every call now times out.',
      'Each timeout is retried 3 times, so Inventory receives about four times the traffic exactly when it is weakest. Its queue fills and it goes down.',
      'At 60 s the slowdown is gone, yet Inventory never recovers: the retries alone keep it overloaded (a metastable failure). The outage outlives its cause.',
    ],
    tryNext: [
      'Select the API → Inventory connection and set Circuit breaker to 50%: calls fail fast during the slowdown, and the system is healthy again about 15 s after Inventory is.',
      'Set Retries to 0: half the orders fail during the slowdown, but everything recovers the moment Inventory does.',
      'Set Retries to 1 with 500 ms backoff: half the extra load, and Inventory still does not recover. Fewer retries alone is not enough.',
    ],
    durationSec: 120,
    loadProfile: 'baseline',
    script: [
      { at: 30, type: 'addLatency', nodeId: 'inventory', ms: 400, label: 'Inventory latency +400 ms' },
      { at: 60, type: 'clearLatency', nodeId: 'inventory', label: 'Inventory latency back to normal' },
    ],
    nodes: [
      { id: 'users', componentId: 'users', label: 'Shoppers', x: col(0), y: row(0.5), params: { users: 3000, requestsPerSecond: 300 } },
      { id: 'lb', componentId: 'nginx', label: 'Nginx', x: col(1), y: row(0.5) },
      { id: 'api', componentId: 'dotnet-kestrel', label: 'Order API', x: col(2), y: row(0.5), params: { vcpu: 4, cpuMsPerRequest: 4 } },
      { id: 'inventory', componentId: 'dotnet-kestrel', label: 'Inventory service', x: col(3), y: row(0), params: { vcpu: 2, cpuMsPerRequest: 5, maxQueued: 300 } },
      { id: 'db', componentId: 'postgresql', label: 'PostgreSQL', x: col(4), y: row(0.5), params: { vcpu: 4, queryMs: 3, maxConnections: 200 } },
    ],
    edges: [
      { source: 'users', target: 'lb', latencyMs: 30 },
      { source: 'lb', target: 'api' },
      { source: 'api', target: 'inventory', latencyMs: 1, timeoutMs: 300, retries: 3, backoffMs: 50 },
      { source: 'inventory', target: 'db', latencyMs: 1 },
      { source: 'api', target: 'db', latencyMs: 1 },
    ],
  },
];

export function findTemplate(id: string): ArchitectureTemplate | undefined {
  return TEMPLATES.find((template) => template.id === id);
}
