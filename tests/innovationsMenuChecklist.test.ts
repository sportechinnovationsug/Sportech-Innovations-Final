import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_INNOVATIONS_NAV_ITEMS,
  buildGetStartedServiceChecklist,
  filterExploreNavItems,
} from '../src/utils/siteContent';
import { InnovationsNavItem, InnovationsServiceItem } from '../src/types';

test('Explore menu excludes "Our Services" by default and when loaded from cached/remote nav items', () => {
  assert.equal(
    DEFAULT_INNOVATIONS_NAV_ITEMS.some((item) => item.slug === 'our-services' || item.id === 'nav-our-services'),
    false
  );

  const remoteNavWithLegacyOurServices: InnovationsNavItem[] = [
    ...DEFAULT_INNOVATIONS_NAV_ITEMS,
    {
      id: 'nav-our-services',
      label: 'Our Services',
      slug: 'our-services',
      summary: '',
      body: '',
      actionType: 'section',
      sortOrder: 2,
      isActive: true,
      subItems: [
        { id: 'sub-sportech-education', label: 'Sportech Education', actionType: 'enter_education', sortOrder: 1 },
        { id: 'sub-sportech-podcast', label: 'Sportech Podcast', actionType: 'enter_podcast', sortOrder: 2 },
      ],
    },
  ];

  const filtered = filterExploreNavItems(remoteNavWithLegacyOurServices);
  assert.equal(filtered.some((item) => item.slug === 'our-services' || item.id === 'nav-our-services'), false);
  assert.equal(filtered.some((item) => item.slug === 'company'), true);
});

test('Get Started checklist always includes Sportech Education, Sportech Podcast, Sportech Shop, and Our Services sub-items without duplicates', () => {
  const partialServices: InnovationsServiceItem[] = [
    {
      id: 'svc-custom-lab',
      title: 'Sportech Analytics Lab',
      tagline: 'Performance Insights',
      description: '',
      badgeText: 'BETA',
      status: 'live',
      ctaLabel: 'Open Analytics',
      actionType: 'external_url',
      targetUrl: 'https://analytics.sportech.ug',
      isFeatured: true,
      sortOrder: 4,
      isActive: true,
    },
  ];

  const legacyNav: InnovationsNavItem[] = [
    {
      id: 'nav-our-services',
      label: 'Our Services',
      slug: 'our-services',
      summary: '',
      body: '',
      actionType: 'section',
      sortOrder: 2,
      isActive: true,
      subItems: [
        { id: 'sub-sportech-education', label: 'Sportech Education', actionType: 'enter_education', sortOrder: 1 },
        { id: 'sub-sportech-podcast', label: 'Sportech Podcast', actionType: 'enter_podcast', sortOrder: 2 },
        { id: 'sub-sportech-shop', label: 'Sportech Shop', actionType: 'enter_shop', sortOrder: 3 },
        {
          id: 'sub-sportech-clinics',
          label: 'Sportech Clinics',
          actionType: 'external_url',
          targetValue: 'https://clinics.sportech.ug',
          sortOrder: 5,
        },
      ],
    },
  ];

  const checklist = buildGetStartedServiceChecklist(partialServices, legacyNav);
  const titles = checklist.map((s) => s.title);

  assert.ok(titles.includes('Sportech Education'));
  assert.ok(titles.includes('Sportech Podcast'));
  assert.ok(titles.includes('Sportech Shop'));
  assert.ok(titles.includes('Sportech Analytics Lab'));
  assert.ok(titles.includes('Sportech Clinics'));

  // Ensure core platforms are never duplicated
  assert.equal(checklist.filter((s) => s.actionType === 'enter_education').length, 1);
  assert.equal(checklist.filter((s) => s.actionType === 'enter_podcast').length, 1);
  assert.equal(checklist.filter((s) => s.actionType === 'enter_shop').length, 1);
});
