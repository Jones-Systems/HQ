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
import { escapeText } from '../../../components/src/model/html.ts';
import { brandId as componentsBrandId } from '../../../components/src/model/ids.ts';
import { webCryptoDigest } from '../../../components/src/model/jcs.ts';
import { resolveTokens, tokensToCss } from '../../../components/src/model/tokens.ts';
import { ComponentLibrary } from '../../../components/src/workspace/library.ts';
import { SYNTHETIC_BUTTON, SYNTHETIC_CARD, SYNTHETIC_MOTION, SYNTHETIC_SYSTEM } from '../../../components/src/fixtures.ts';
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
import {
  ADD_LABEL, HOTSPOTS, MOBILE, REFERENCE_BRAND, REFERENCE_BUTTON, REFERENCE_HERO, REFERENCE_WEB,
  renderReference, renderScene, renderThumbnail, SAMPLE_BRAND, SCENES, type Box, type SceneId,
} from './larkspur.ts';
import { EARL, FOREST, INK, JASMINE, ROSE, WINE, type Blend } from './tea-art.ts';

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

const baseline: VersionPlan = { scene: 'home-v1', view: 'home', label: 'First pass' };
const candidate: VersionPlan = { scene: 'home-v2', view: 'home', label: 'Bolder hero', basedOn: 'home-first-pass' };
const shop: VersionPlan = { scene: 'shop', view: 'shop', label: 'First pass' };
const mobile: readonly VersionPlan[] = [
  { scene: 'home-mobile', view: 'home-m', label: 'First pass' },
  { scene: 'product-mobile', view: 'product-m', label: 'First pass' },
  { scene: 'cart-mobile', view: 'cart-m', label: 'First pass' },
  { scene: 'checkout-mobile', view: 'checkout-m', label: 'First pass' },
  { scene: 'done-mobile', view: 'done-m', label: 'First pass' },
];
// Projects uses the last thumbnail for the cover. Keep the landscape candidate last without changing board order.
const VERSIONS = [baseline, shop, ...mobile, candidate];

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
        { id: 'h-home-shop', screenId: 'home', label: 'Shop Earl Grey', rect: rect(HOTSPOTS.homeMobileShop), transition: go(toScreen('product')) },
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
        { id: 'h-home-shop', screenId: 'home', label: 'Shop teas', rect: rect(HOTSPOTS.homeShop), transition: go(toScreen('shop')) },
        { id: 'h-shop-home', screenId: 'shop', label: 'Larkspur Tea Co. logo', rect: rect(HOTSPOTS.shopHome), transition: go(toScreen('home'), 'pop') },
      ],
    },
  ];
  for (const raw of flows) {
    const parsed = parseFlow(raw);
    if (!parsed.ok) throw new Error(`The sample flow ${String(raw.id)} is invalid: ${parsed.errors.join('; ')}`);
    await flowRepository.save(parsed.flow);
  }

  // The held blueprint reads the declared props. Keep the same defaults in the markup for a static preview.
  const library = new ComponentLibrary(createComponentsStorage(documents), webCryptoDigest);
  const colors: Record<string, string> = { 'color.brand.primary': FOREST, 'color.brand.danger': WINE, 'color.neutral.700': INK };
  const system = await library.saveDesignSystem({
    ...SYNTHETIC_SYSTEM, name: SAMPLE_BRAND,
    tokens: SYNTHETIC_SYSTEM.tokens.map((token) => ({ ...token, value: colors[token.id] ?? token.value })),
  });
  // The canvas provider can omit tokens. An explicitly selected system still takes precedence.
  const defaults = `@layer defaults{${tokensToCss(resolveTokens(system).values)}}`;
  const button = await library.saveSource({
    ...SYNTHETIC_BUTTON, name: 'Shop action',
    markup: `<button class="btn" type="button" data-size="lg" data-motion-target="button"><span class="label">${escapeText(ADD_LABEL)}</span></button>`,
    styles: defaults + SYNTHETIC_BUTTON.styles,
    props: {
      ...SYNTHETIC_BUTTON.props,
      label: { ...SYNTHETIC_BUTTON.props.label, default: ADD_LABEL },
      size: { ...SYNTHETIC_BUTTON.props.size, default: 'lg' },
      radius: { ...SYNTHETIC_BUTTON.props.radius, default: 24 },
    },
  });
  await library.saveVariants(button, { componentId: button.componentId, sourceRevision: 1, variants: [
    { id: 'primary', name: 'Product detail', props: {} },
    { id: 'checkout', name: 'Cart footer', props: { label: 'Checkout' } },
    { id: 'remove', name: 'Cart row', props: { label: 'Remove', size: 'sm', tone: 'danger' } },
    { id: 'disabled', name: 'Unavailable', props: { label: 'Sold out', disabled: true } },
  ] });
  const tastingNote = (tea: Blend) => `${tea.notes} · 100 g · $${tea.price}`;
  const card = await library.saveSource({
    ...SYNTHETIC_CARD, name: 'Tea tasting card',
    markup: `<article class="card" data-motion-target="card"><h2 class="title">${escapeText(EARL.name)}</h2>`
      + `<p class="body">${escapeText(tastingNote(EARL))}</p><span class="badge" data-motion-target="badge">Best seller</span></article>`,
    styles: defaults + SYNTHETIC_CARD.styles + '.title{font:24px Georgia,serif;letter-spacing:-.5px}.card{box-shadow:none}.body{font-size:14px}',
    props: {
      ...SYNTHETIC_CARD.props,
      title: { ...SYNTHETIC_CARD.props.title, default: EARL.name },
      body: { ...SYNTHETIC_CARD.props.body, default: tastingNote(EARL) },
      surface: { ...SYNTHETIC_CARD.props.surface, default: EARL.ground },
    },
  });
  await library.saveVariants(card, { componentId: card.componentId, sourceRevision: 1, variants: [EARL, JASMINE, ROSE].map((tea) => ({
    id: slug(tea.name), name: tea.kind, props: {
      title: tea.name, body: tastingNote(tea), surface: tea.ground, showBadge: tea === EARL,
    },
  })) });
  const study = await library.saveMotionStudy({ ...SYNTHETIC_MOTION, title: 'Tea card entrance' });
  await library.setProjectMembership({
    projectId: componentsBrandId('ProjectId', SAMPLE_PROJECT.id),
    components: [{ componentId: button.componentId, revision: 1 }, { componentId: card.componentId, revision: 1 }],
    studies: [{ studyId: study.id, revision: 1 }],
  });

  // --- compare: the two Home versions side by side, baseline and candidate
  const home1 = staticCaptureOf(versionOf(baseline), SAMPLE_PROJECT.id)!;
  const home2 = staticCaptureOf(versionOf(candidate), SAMPLE_PROJECT.id)!;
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
  arrangement = addArtboard(arrangement, { id: artboardId('board-flow'), name: 'Buy a tin: mobile flow', frame: { x: 40, y: 500, width: 2320, height: 620 } });
  const place = (n: number, descriptor: CanvasItemDescriptor, frame: Rect) => {
    arrangement = addPlacement(arrangement, { id: canvasItemId(`item-${n}`), ref: descriptor.ref, frame });
  };
  [baseline, candidate, shop].forEach((plan, i) => place(i + 1, itemFor(plan), { x: 80 + i * 600, y: 80, width: 480, height: 300 }));
  mobile.forEach((plan, index) => place(4 + index, itemFor(plan), {
    x: 80 + index * 502, y: 560, width: Math.round(500 * MOBILE.w / MOBILE.h), height: 500,
  }));
  const component = componentsProvider.list(cid)[0];
  if (component) place(4 + mobile.length, component, { x: 1880, y: 80, width: 440, height: 300 });
  const canvasStorage = createCanvasStorage(documents);
  await canvasStorage.readDocument('workspace', arrangementKey(arrangement.canvasId)); // the storage requires a read before a write
  await canvasStorage.writeDocument('workspace', arrangementKey(arrangement.canvasId), encodeArrangement(arrangement));

  // --- references and graph links (through the same environment Design's References section opens)
  const closure = createClosureWorkspace(documents, undefined);
  const references = await closure.references();
  const rights = { status: 'permitted', basis: 'Sample reference drawn for this sample; not a real site or app' } as const;
  // Reuse the same PNG for each library entry and its exact graph capture, including both portrait screens.
  const asset = (seed: number, { w, h }: { w: number; h: number }) => ({
    bytes: renderReference(seed, w, h), mediaType: 'image/png' as const, w, h,
  });
  const hero = asset(0, REFERENCE_WEB);
  const grid = asset(1, REFERENCE_WEB);
  const confirmation = asset(2, MOBILE);
  const express = asset(3, MOBILE);
  const referenceShop = `${REFERENCE_BRAND} (sample)`;
  const candidates: readonly ReferenceImportCandidate[] = [
    { kind: 'screenshot', title: 'Tea shop hero with one product', source: { kind: 'url', url: 'https://tea.example.test/' }, capturedAt: '2026-11-18T10:00:00.000Z',
      notes: 'The rose tin and the Shop rose button share the first screen. Try the same pairing for Earl Grey.',
      capturedBy: 'observed', tags: ['hero', 'tea', 'sample'], rights, asset: hero },
    { kind: 'screenshot', title: 'Product grid with filter chips', source: { kind: 'url', url: 'https://tea.example.test/shop' }, capturedAt: '2026-11-18T10:20:00.000Z',
      notes: 'Taste notes sit under each blend, so shoppers can compare three teas before opening a product.',
      capturedBy: 'observed', tags: ['grid', 'filters', 'sample'], rights, asset: grid },
    { kind: 'screenshot', title: 'Order confirmation with delivery estimate', source: { kind: 'app', platform: 'ios', appId: 'com.example.tea', appName: referenceShop, screen: 'confirmation' },
      notes: 'The delivery dates stay visible alongside the current shipping step.',
      capturedAt: '2026-11-19T09:00:00.000Z', capturedBy: 'observed', tags: ['confirmation', 'sample'], rights, asset: confirmation },
    { kind: 'screenshot', title: 'Express checkout sheet', source: { kind: 'app', platform: 'ios', appId: 'com.example.tea', appName: referenceShop, screen: 'express' },
      notes: 'The sheet keeps the chosen tin in view and repeats the full total on the payment button.',
      capturedAt: '2026-11-19T09:30:00.000Z', capturedBy: 'observed', tags: ['checkout', 'sample'], rights, asset: express },
  ];
  let imported = 0;
  for (const candidate of candidates) {
    const result = await references.library.importReference(candidate);
    if (result.status !== 'created') throw new Error('A sample reference was not created');
    imported += 1;
    if (imported <= 2) await references.library.useInProject(result.id, SAMPLE_PROJECT.id);
  }
  const relative = ({ x, y, w, h }: Box) => ({ x: x / REFERENCE_WEB.w, y: y / REFERENCE_WEB.h, w: w / REFERENCE_WEB.w, h: h / REFERENCE_WEB.h });
  const site: WebsiteTreeCandidate = {
    kind: 'website', origin: 'https://tea.example.test', title: referenceShop,
    pages: [
      { url: 'https://tea.example.test/', title: 'Home', captures: [{ kind: 'screenshot', capturedAt: '2026-11-18T10:00:00.000Z', capturedBy: 'observed', asset: hero,
        anchors: [{ key: 'hero', kind: 'section', label: 'Hero', rect: relative(REFERENCE_HERO) },
          { key: 'hero-cta', kind: 'element', label: 'Primary call to action', parentKey: 'hero', rect: relative(REFERENCE_BUTTON) }] }] },
      { url: 'https://tea.example.test/shop', title: 'Shop', captures: [{ kind: 'screenshot', capturedAt: '2026-11-18T10:20:00.000Z', capturedBy: 'observed', asset: grid }] },
    ],
  };
  const app: AppTreeCandidate = {
    kind: 'app', platform: 'ios', appId: 'com.example.tea', title: referenceShop,
    screens: [
      { key: 'confirmation', title: 'Confirmation', captures: [{ kind: 'screenshot', capturedAt: '2026-11-19T09:00:00.000Z', capturedBy: 'observed', asset: confirmation }] },
      { key: 'express', title: 'Express checkout', captures: [{ kind: 'screenshot', capturedAt: '2026-11-19T09:30:00.000Z', capturedBy: 'observed', asset: express }] },
    ],
    flows: [{ key: 'order', title: 'Order a tin', steps: ['express', 'confirmation'] }],
  };
  for (const tree of [site, app]) {
    const outcome = await references.graph.importTree(tree);
    if (!outcome.ok) throw new Error('A sample reference graph was rejected');
  }
  return { project: SAMPLE_PROJECT, versions: content.versions.length, flows: flows.length, references: imported };
}
