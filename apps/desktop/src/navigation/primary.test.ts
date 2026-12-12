// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import { buildNavModel, type NavNode } from '@hq/ui';
import { designRegistry, buildDesignNavNodes } from '../../../../modules/design/ui/index.ts';
import { parseWorkDestination } from '../../../../modules/work/nav/routes';
import { topicsDestination } from '../../../../modules/wiki/ui/src/destinations.ts';
import { designPlaces, designTree, workspaceNode, workspaceTrees } from './primary';
import { buildCommands } from './commands';

describe('the shared destination tree', () => {
  it('projects the production registry once and keeps the original routes, including future sections', () => {
    const future: NavNode = { id: 'section:future', label: 'Future', destination: 'review/future' };
    const areas = [...buildDesignNavNodes(designRegistry), { id: 'area:new', label: 'New', destination: null, children: [future] }];
    const tree = designTree(areas);
    expect(tree.map(node => node.label)).toEqual(['Projects', 'Canvas', 'Flows', 'Compare', 'Feedback', 'Inspiration', 'Project tools']);
    expect(tree.find(node => node.label === 'Feedback')?.destination).toBe('review/annotations');
    expect(tree.find(node => node.label === 'Inspiration')?.children?.map(node => node.label)).toEqual(['References', 'Taste', 'Components']);
    const model = buildNavModel(tree);
    expect(model.limited).toBe(false);
    for (const section of areas.flatMap(area => area.children ?? [])) {
      expect(model.entries.get(section.id)?.node.destination).toBe(section.destination);
    }
    expect(tree.find(node => node.label === 'Compare')?.children?.map(node => node.destination)).toEqual([
      'review/compare/strip', 'review/compare/before-after', 'review/compare/swipe', 'review/compare/matrix',
    ]);
    expect(designRegistry.get('flows')?.subRoutes?.fixed.map(item => item.id)).toEqual(['player', 'storyboards', 'outline', 'board']);
    expect(tree.find(node => node.label === 'Flows')?.children).toBeUndefined();
    expect(new Set(designPlaces(tree).map(place => place.destination)).size).toBe(designPlaces(tree).length);
  });

  it('searches real Design sections off-domain and defers to mounted callbacks without running them', () => {
    const places = designPlaces(designTree(buildDesignNavNodes(designRegistry)));
    const base = { appearance: 'system', settingsOpen: false, mac: false, back: null, designPlaces: places } as const;
    const other = buildCommands({ ...base, domain: 'work' });
    const feedback = other.find(item => item.title === 'Feedback')!;
    expect(feedback.keywords).toContain('annotations');
    expect(feedback.browse).toBe(false);
    expect(feedback.action).toEqual({ type: 'navigate', domain: 'design', destination: 'review/annotations' });
    const run = vi.fn();
    const live = buildCommands({ ...base, domain: 'design', host: [{ id: 'design.section:canvas', title: 'Open Canvas', run }] });
    expect(live.filter(command => /Canvas$/u.test(command.title)).map(command => command.id)).toEqual(['host:design.section:canvas']);
    expect(run).not.toHaveBeenCalled();
  });

  it('tracks the owning parsers across dates, cards, aliases, namespaces and unknown addresses', () => {
    expect(workspaceNode('work', 'home')).toBe('work:board');
    expect(workspaceNode('work', 'calendar/2026-12')).toBe('work:calendar');
    expect(workspaceNode('work', 'lists')).toBe('work:by-date');
    expect(workspaceNode('work', 'item/a1', 'board/week')).toBe('work:week');
    expect(workspaceNode('work', 'board/plan/weekly')).toBe('work:week');
    expect(workspaceNode('work', 'item/a1', 'board/plan/weekly')).toBe('work:week');
    expect(workspaceNode('work', 'board/plan/custom')).toBeNull();
    expect(workspaceNode('work', 'missing')).toBeNull();
    expect(workspaceNode('social', 'library/new')).toBe('social:library');
    expect(workspaceNode('social', 'home')).toBe('social:overview');
    expect(workspaceNode('wiki', topicsDestination('appdev')!)).toBe('wiki:appdev');
    for (const node of workspaceTrees.work) expect(parseWorkDestination(node.destination!)?.kind).toBe('page');
  });
});
