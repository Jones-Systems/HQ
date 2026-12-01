/**
 * Seeds the sample workspace: a fictional project, "Larkspur Tea Co.", with views, versions and synthetic captures,
 * two saved flows, a populated board, two comparable versions, components and references with graph links.
 *
 * Everything goes through the same repositories and storage adapters the production workspace uses, over the
 * in-memory transport, so the sample exercises real code paths. Nothing here touches a durable store: the documents
 * it writes live in memory for this session only.
 */
import type { ProjectContext } from '@hq/contracts';
import type { WorkspaceRecords } from '../../storage/index.ts';
import {
  createCanvasStorage, createComponentsStorage, createCompareStorage, createFlowsStorage, createProjectsStorage,
} from '../../storage/index.ts';
import { addArtboard, addPlacement, emptyArrangement } from '../../../canvas/src/arrangement.ts';
import { arrangementKey, encodeArrangement } from '../../../canvas/src/codec.ts';
import { artboardId, canvasId, canvasItemId, type CanvasItemDescriptor, type Rect } from '../../../canvas/src/contract.ts';
import { createComponentsCanvasProvider } from '../../../components/src/review/canvas-provider.ts';
import { brandId as componentsBrandId } from '../../../components/src/model/ids.ts';
import { webCryptoDigest } from '../../../components/src/model/jcs.ts';
import { ComponentLibrary } from '../../../components/src/workspace/library.ts';
import {
  SYNTHETIC_BUTTON, SYNTHETIC_BUTTON_VARIANTS, SYNTHETIC_CARD, SYNTHETIC_CARD_VARIANTS, SYNTHETIC_MOTION, SYNTHETIC_SYSTEM,
} from '../../../components/src/fixtures.ts';
import { comparisonId, panelId, projectId as compareProjectId } from '../../../compare/src/ids.ts';
import { createComparison, staticSource } from '../../../compare/src/model.ts';
import { comparisonKey, serializeComparison } from '../../../compare/src/persist.ts';
import { parseFlow } from '../../../flows/src/model.ts';
import { createFlowRepository } from '../../../flows/src/repository.ts';
import { addVersion, addView, type CaptureBinding, type ProjectContent, type ViewKind } from '../../../projects/src/content.ts';
import { versionId as projectsVersionId, viewId as projectsViewId, projectId as projectsProjectId } from '../../../projects/src/ids.ts';
import { ProjectContentRepository } from '../../../projects/src/repository.ts';
import { createProvisionalLocalRegistry } from '../../../projects/src/registry.ts';
import { previewRefFor } from '../../../projects/fakes/index.ts';
import type { ReferenceImportCandidate } from '../../../references/src/contract.ts';
import type { AppTreeCandidate, WebsiteTreeCandidate } from '../../../references/src/graph-contract.ts';
import { createCanvasProviderAdapter } from '../canvas-adapter.ts';
import { staticCaptureOf } from '../compare-catalog.ts';
import { createClosureWorkspace } from '../closure-workspace.ts';
import { SYNTHETIC_TAG } from '../labels.ts';
import { createProjectVersionsProvider } from '../project-versions.ts';
import { canvasProjectIdFor, shellProjectIdFor } from '../fake-workspace.ts';
import { HOTSPOTS, renderReference, renderScene, renderThumbnail, SAMPLE_BRAND, SCENES, type Box, type SceneId } from './larkspur.ts';

export const SAMPLE_PROJECT: ProjectContext = Object.freeze({ id: 'larkspur-tea-co', name: `${SAMPLE_BRAND} (sample)` });

/** A steady clock so the sample's timestamps read as one working week and never change between runs. */
function sampleClock(): { now(): string } {
  let at = Date.UTC(2026, 10, 23, 9, 0, 0);
  return { now: () => { const value = new Date(at).toISOString(); at += 37 * 60_000; return value; } };
}

interface VersionPlan { readonly scene: SceneId; readonly view: string; readonly label: string; readonly basedOn?: string }
interface ViewPlan { readonly id: string; readonly title: string; readonly kind: ViewKind }

const VIEWS: readonly ViewPlan[] = [
  { id: 'home', title: 'Home', kind: 'page' },
  { id: 'shop', title: 'Shop', kind: 'page' },
  { id: 'home-m', title: 'Home (mobile)', kind: 'screen' },
  { id: 'product-m', title: 'Product (mobile)', kind: 'screen' },
  { id: 'cart-m', title: 'Cart (mobile)', kind: 'screen' },
  { id: 'checkout-m', title: 'Checkout (mobile)', kind: 'screen' },
  { id: 'done-m', title: 'Order placed (mobile)', kind: 'screen' },
];

const VERSIONS: readonly VersionPlan[] = [
  { scene: 'home-v1', view: 'home', label: 'First pass' },
  { scene: 'home-v2', view: 'home', label: 'Bolder hero', basedOn: 'home-first-pass' },
  { scene: 'shop', view: 'shop', label: 'First pass' },
  { scene: 'home-mobile', view: 'home-m', label: 'First pass' },
  { scene: 'product-mobile', view: 'product-m', label: 'First pass' },
  { scene: 'cart-mobile', view: 'cart-m', label: 'First pass' },
  { scene: 'checkout-mobile', view: 'checkout-m', label: 'First pass' },
  { scene: 'done-mobile', view: 'done-m', label: 'First pass' },
];

const slug = (text: string): string => text.toLowerCase().replace(/[^a-z0-9]+/gu, '-').replace(/^-|-$/gu, '');
const versionIdFor = (plan: VersionPlan): string => `${plan.view}-${slug(plan.label)}`;
const rect = (box: Box) => ({ x: box.x, y: box.y, width: box.w, height: box.h });

export interface SeedReport {
  readonly project: ProjectContext;
  readonly versions: number;
  readonly flows: number;
  readonly references: number;
}

/** Writes the sample into `documents`. Call once, before the workspace reads anything. */
export async function seedSampleWorkspace(documents: WorkspaceRecords): Promise<SeedReport> {
  const clock = sampleClock();
  const projectStorage = createProjectsStorage(documents);
  const id = projectsProjectId(SAMPLE_PROJECT.id);

  // --- registry and content: views, versions, captures (blobs hold the bytes; content holds only references)
  const registry = createProvisionalLocalRegistry({ storage: projectStorage, clock, ids: { next: () => SAMPLE_PROJECT.id } });
  await registry.create({ name: SAMPLE_PROJECT.name });
  const repository = new ProjectContentRepository(projectStorage, clock);

  const bindings = new Map<string, { binding: CaptureBinding; thumbnail: Awaited<ReturnType<typeof previewRefFor>> }>();
  for (const [index, plan] of VERSIONS.entries()) {
    const full = renderScene(plan.scene); const thumb = renderThumbnail(plan.scene);
    const capture = await documents.putBlob(full.png);
    const thumbRef = await previewRefFor(thumb.png, 'image/png', thumb.width, thumb.height);
    await documents.putBlob(thumb.png, { expectedDigest: thumbRef.digest as never });
    const scene = SCENES[plan.scene];
    bindings.set(versionIdFor(plan), {
      thumbnail: thumbRef,
      binding: { route: scene.route, viewport: { ...scene.viewport }, sourceRevision: `sample-rev-${index + 1}`, captureDigest: capture.digest },
    });
  }
  await repository.update(id, (initial, now) => {
    let next: ProjectContent = initial;
    for (const view of VIEWS) next = addView(next, { id: projectsViewId(`${SAMPLE_PROJECT.id}-${view.id}`), title: view.title, kind: view.kind }, now);
    for (const plan of VERSIONS) {
      const stored = bindings.get(versionIdFor(plan))!;
      next = addVersion(next, {
        id: projectsVersionId(`${SAMPLE_PROJECT.id}-${versionIdFor(plan)}`), viewId: projectsViewId(`${SAMPLE_PROJECT.id}-${plan.view}`),
        label: plan.label, capture: stored.binding, thumbnail: stored.thumbnail, origin: 'synthetic-fixture',
        ...(plan.basedOn === undefined ? {} : { basedOn: projectsVersionId(`${SAMPLE_PROJECT.id}-${plan.basedOn}`) }),
      }, now);
    }
    return next;
  });
  const loaded = await repository.load(id);
  if (loaded.status !== 'ok') throw new Error('The sample project content could not be read back');
  const content = loaded.content;
  const versionOf = (plan: VersionPlan) => content.versions.find((item) => item.id === `${SAMPLE_PROJECT.id}-${versionIdFor(plan)}`)!;
  const versionByView = (view: string) => versionOf(VERSIONS.filter((plan) => plan.view === view).at(-1)!);

  // --- flows: one mobile checkout path and one short desktop path
  const flowRepository = createFlowRepository(createFlowsStorage(documents));
  const screen = (screenId: string, title: string, view: string) => {
    const version = versionByView(view);
    return { id: screenId, title, versionId: version.id, route: version.capture.route, state: 'default', viewport: version.capture.viewport, captureDigest: version.capture.captureDigest };
  };
  const go = (target: Record<string, unknown>, animation = 'push', durationMs = 260) => ({ target, animation, durationMs });
  const toScreen = (screenId: string) => ({ kind: 'screen', screenId });
  const flows = [
    {
      schema: 'hq.design.flow/v1', id: `${SAMPLE_PROJECT.id}-buy-a-tin`, projectId: SAMPLE_PROJECT.id, title: 'Buy a tin (mobile)', platform: 'ios', start: 'home',
      routes: [{ route: '/', states: ['default'] }, { route: '/shop/earl-grey', states: ['default'] }, { route: '/cart', states: ['default'] },
        { route: '/checkout', states: ['default'] }, { route: '/order/done', states: ['default'] }],
      screens: [screen('home', 'Home', 'home-m'), screen('product', 'Earl Grey', 'product-m'), screen('cart', 'Cart', 'cart-m'),
        screen('checkout', 'Checkout', 'checkout-m'), screen('done', 'Order placed', 'done-m')],
      hotspots: [
        { id: 'h-home-shop', screenId: 'home', label: 'Shop teas', rect: rect(HOTSPOTS.homeMobileShop), transition: go(toScreen('product')) },
        { id: 'h-home-card', screenId: 'home', label: 'Earl Grey card', rect: rect(HOTSPOTS.homeMobileCard), transition: go(toScreen('product')) },
        { id: 'h-product-back', screenId: 'product', label: 'Back', rect: rect(HOTSPOTS.productBack), transition: go({ kind: 'back' }, 'pop') },
        { id: 'h-product-add', screenId: 'product', label: 'Add to cart', rect: rect(HOTSPOTS.productAdd), transition: go(toScreen('cart')) },
        { id: 'h-cart-back', screenId: 'cart', label: 'Back', rect: rect(HOTSPOTS.cartBack), transition: go({ kind: 'back' }, 'pop') },
        { id: 'h-cart-checkout', screenId: 'cart', label: 'Checkout', rect: rect(HOTSPOTS.cartCheckout), transition: go(toScreen('checkout')) },
        { id: 'h-checkout-back', screenId: 'checkout', label: 'Back', rect: rect(HOTSPOTS.checkoutBack), transition: go({ kind: 'back' }, 'pop') },
        { id: 'h-checkout-pay', screenId: 'checkout', label: 'Pay', rect: rect(HOTSPOTS.checkoutPay), transition: go(toScreen('done'), 'fade') },
        { id: 'h-done-home', screenId: 'done', label: 'Back to shop', rect: rect(HOTSPOTS.doneBackToShop), transition: go(toScreen('home'), 'fade') },
      ],
    },
    {
      schema: 'hq.design.flow/v1', id: `${SAMPLE_PROJECT.id}-find-a-tea`, projectId: SAMPLE_PROJECT.id, title: 'Find a tea (desktop)', platform: 'web', start: 'home',
      routes: [{ route: '/', states: ['default'] }, { route: '/shop', states: ['default'] }],
      screens: [screen('home', 'Home', 'home'), screen('shop', 'Shop', 'shop')],
      hotspots: [
        { id: 'h-home-shop', screenId: 'home', label: 'Shop teas', rect: { x: 48, y: 392, width: 168, height: 52 }, transition: go(toScreen('shop')) },
        { id: 'h-shop-home', screenId: 'shop', label: 'Larkspur Tea Co. logo', rect: rect(HOTSPOTS.shopHome), transition: go(toScreen('home'), 'pop') },
      ],
    },
  ];
  for (const raw of flows) {
    const parsed = parseFlow(raw);
    if (!parsed.ok) throw new Error(`The sample flow ${String(raw.id)} is invalid: ${parsed.errors.join('; ')}`);
    await flowRepository.save(parsed.flow);
  }

  // --- components (synthetic fixtures from the components lane, attached to this project)
  const library = new ComponentLibrary(createComponentsStorage(documents), webCryptoDigest);
  const button = await library.saveSource(SYNTHETIC_BUTTON);
  await library.saveVariants(button, { componentId: button.componentId, sourceRevision: 1, variants: SYNTHETIC_BUTTON_VARIANTS });
  const card = await library.saveSource(SYNTHETIC_CARD);
  await library.saveVariants(card, { componentId: card.componentId, sourceRevision: 1, variants: SYNTHETIC_CARD_VARIANTS });
  await library.saveDesignSystem(SYNTHETIC_SYSTEM);
  const study = await library.saveMotionStudy(SYNTHETIC_MOTION);
  await library.setProjectMembership({
    projectId: componentsBrandId('ProjectId', SAMPLE_PROJECT.id),
    components: [{ componentId: button.componentId, revision: 1 }, { componentId: card.componentId, revision: 1 }],
    studies: [{ studyId: study.id, revision: 1 }],
  });

  // --- compare: the two Home versions side by side, baseline and candidate
  const home1 = staticCaptureOf(versionOf(VERSIONS[0]!), SAMPLE_PROJECT.id)!;
  const home2 = staticCaptureOf(versionOf(VERSIONS[1]!), SAMPLE_PROJECT.id)!;
  const comparison = createComparison(comparisonId(`${SAMPLE_PROJECT.id}-compare`), compareProjectId(SAMPLE_PROJECT.id), [
    { id: panelId('baseline'), role: 'baseline', source: staticSource(home1), viewport: { ...home1.viewport }, width: 520 },
    { id: panelId('candidate'), role: 'candidate', source: staticSource(home2), viewport: { ...home2.viewport }, width: 520 },
  ]);
  await createCompareStorage(documents).write(comparisonKey(comparison.id), serializeComparison(comparison));

  // --- board: artboards, version frames and a component, arranged so the checkout flow reads left to right
  const cid = canvasProjectIdFor(SAMPLE_PROJECT.id)!;
  const versions = createProjectVersionsProvider({ repository, storageTag: SYNTHETIC_TAG, toContentProject: shellProjectIdFor });
  const componentsProvider = createCanvasProviderAdapter({
    source: createComponentsCanvasProvider({ library, digest: webCryptoDigest, designSystemId: null }), label: 'Components', tag: SYNTHETIC_TAG,
    toSourceProject: (project) => componentsBrandId('ProjectId', shellProjectIdFor(project)),
  });
  await versions.refresh(cid); await componentsProvider.refresh(cid);
  const listed = versions.list(cid);
  const itemFor = (plan: VersionPlan): CanvasItemDescriptor => {
    const version = versionOf(plan);
    const found = listed.find((item) => item.ref.revision === version.id);
    if (!found) throw new Error(`The board provider did not list ${version.id}`);
    return found;
  };
  let arrangement = emptyArrangement(canvasId(`${cid}-canvas`), cid);
  arrangement = addArtboard(arrangement, { id: artboardId('board-desktop'), name: 'Desktop pages', frame: { x: 40, y: 40, width: 2320, height: 400 } });
  arrangement = addArtboard(arrangement, { id: artboardId('board-flow'), name: 'Buy a tin: mobile flow', frame: { x: 40, y: 500, width: 2320, height: 560 } });
  const place = (n: number, descriptor: CanvasItemDescriptor, frame: Rect) => {
    arrangement = addPlacement(arrangement, { id: canvasItemId(`item-${n}`), ref: descriptor.ref, frame });
  };
  place(1, itemFor(VERSIONS[0]!), { x: 80, y: 80, width: 480, height: 300 });
  place(2, itemFor(VERSIONS[1]!), { x: 680, y: 80, width: 480, height: 300 });
  place(3, itemFor(VERSIONS[2]!), { x: 1280, y: 80, width: 480, height: 300 });
  const mobile = VERSIONS.filter((plan) => plan.scene.endsWith('-mobile'));
  mobile.forEach((plan, index) => place(4 + index, itemFor(plan), { x: 80 + index * 480, y: 560, width: 240, height: 480 }));
  const component = componentsProvider.list(cid)[0];
  if (component) place(4 + mobile.length, component, { x: 1920, y: 80, width: 320, height: 240 });
  const canvasStorage = createCanvasStorage(documents);
  await canvasStorage.readDocument('workspace', arrangementKey(arrangement.canvasId)); // the storage requires a read before a write
  await canvasStorage.writeDocument('workspace', arrangementKey(arrangement.canvasId), encodeArrangement(arrangement));

  // --- references and graph links (through the same environment Design's References section opens)
  const closure = createClosureWorkspace(documents, undefined);
  const references = await closure.references();
  const rights = { status: 'permitted', basis: 'Sample reference drawn for this sample; not a real site or app' } as const;
  const candidates: readonly ReferenceImportCandidate[] = [
    { kind: 'screenshot', title: 'Tea shop hero with one product', source: { kind: 'url', url: 'https://tea.example.test/' }, capturedAt: '2026-11-18T10:00:00.000Z',
      capturedBy: 'observed', tags: ['hero', 'tea', 'sample'], rights, asset: { bytes: renderReference(0), mediaType: 'image/png', w: 320, h: 200 } },
    { kind: 'screenshot', title: 'Product grid with filter chips', source: { kind: 'url', url: 'https://tea.example.test/shop' }, capturedAt: '2026-11-18T10:20:00.000Z',
      capturedBy: 'observed', tags: ['grid', 'filters', 'sample'], rights, asset: { bytes: renderReference(1), mediaType: 'image/png', w: 320, h: 200 } },
    { kind: 'screenshot', title: 'Order confirmation with delivery estimate', source: { kind: 'app', platform: 'ios', appId: 'com.example.tea', appName: 'Example Tea (sample)', screen: 'confirmation' },
      capturedAt: '2026-11-19T09:00:00.000Z', capturedBy: 'observed', tags: ['confirmation', 'sample'], rights, asset: { bytes: renderReference(2), mediaType: 'image/png', w: 320, h: 200 } },
    { kind: 'screenshot', title: 'Express checkout sheet', source: { kind: 'app', platform: 'ios', appId: 'com.example.tea', appName: 'Example Tea (sample)', screen: 'express' },
      capturedAt: '2026-11-19T09:30:00.000Z', capturedBy: 'observed', tags: ['checkout', 'sample'], rights, asset: { bytes: renderReference(3), mediaType: 'image/png', w: 320, h: 200 } },
  ];
  let imported = 0;
  for (const candidate of candidates) {
    const result = await references.library.importReference(candidate);
    if (result.status !== 'created') throw new Error('A sample reference was not created');
    imported += 1;
    if (imported <= 2) await references.library.useInProject(result.id, SAMPLE_PROJECT.id);
  }
  const asset = (seed: number, w: number, h: number) => ({ bytes: renderReference(seed, w, h), mediaType: 'image/png' as const, w, h });
  const site: WebsiteTreeCandidate = {
    kind: 'website', origin: 'https://tea.example.test', title: 'Example tea shop (sample)',
    pages: [
      { url: 'https://tea.example.test/', title: 'Home', captures: [{ kind: 'screenshot', capturedAt: '2026-11-18T10:00:00.000Z', capturedBy: 'observed', asset: asset(0, 640, 400),
        anchors: [{ key: 'hero', kind: 'section', label: 'Hero', rect: { x: 0, y: 0, w: 1, h: 0.55 } }, { key: 'hero-cta', kind: 'element', label: 'Primary call to action', parentKey: 'hero', rect: { x: 0.05, y: 0.4, w: 0.2, h: 0.08 } }] }] },
      { url: 'https://tea.example.test/shop', title: 'Shop', captures: [{ kind: 'screenshot', capturedAt: '2026-11-18T10:20:00.000Z', capturedBy: 'observed', asset: asset(1, 640, 400) }] },
    ],
  };
  const app: AppTreeCandidate = {
    kind: 'app', platform: 'ios', appId: 'com.example.tea', title: 'Example tea app (sample)',
    screens: [
      { key: 'confirmation', title: 'Confirmation', captures: [{ kind: 'screenshot', capturedAt: '2026-11-19T09:00:00.000Z', capturedBy: 'observed', asset: asset(2, 390, 844) }] },
      { key: 'express', title: 'Express checkout', captures: [{ kind: 'screenshot', capturedAt: '2026-11-19T09:30:00.000Z', capturedBy: 'observed', asset: asset(3, 390, 844) }] },
    ],
    flows: [{ key: 'order', title: 'Order a tin', steps: ['express', 'confirmation'] }],
  };
  for (const tree of [site, app]) {
    const outcome = await references.graph.importTree(tree);
    if (!outcome.ok) throw new Error('A sample reference graph was rejected');
  }
  return { project: SAMPLE_PROJECT, versions: content.versions.length, flows: flows.length, references: imported };
}
