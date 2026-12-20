import test from 'node:test';
import assert from 'node:assert/strict';
import {
  aggregateAnalyticsEvents,
  classifyDeviceCategory,
  normalizeModuleFromPath,
  resolveDateWindow,
  type AnalyticsEventRecord,
} from './analyticsLogic';

test('classifyDeviceCategory detects desktop, tablet, mobile safely', () => {
  assert.equal(classifyDeviceCategory('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Mobile'), 'mobile');
  assert.equal(classifyDeviceCategory('Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X)'), 'tablet');
  assert.equal(classifyDeviceCategory('Mozilla/5.0 (Windows NT 10.0; Win64; x64)'), 'desktop');
  assert.equal(classifyDeviceCategory(''), 'unknown');
});

test('normalizeModuleFromPath maps application routes cleanly', () => {
  assert.equal(normalizeModuleFromPath('/'), 'Homepage');
  assert.equal(normalizeModuleFromPath('/modules/preventive'), 'Preventive Healthcare');
  assert.equal(normalizeModuleFromPath('/modules/risk'), 'Health Risk Assessments');
  assert.equal(normalizeModuleFromPath('/modules/chat'), 'Consultations & Chat');
  assert.equal(normalizeModuleFromPath('/modules/analytics'), 'Analytics');
});

test('aggregateAnalyticsEvents deduplicates unique visitors and calculates reliable session duration', () => {
  const now = Date.parse('2026-12-19T12:00:00.000Z');
  const events: AnalyticsEventRecord[] = [
    {
      id: 'e1',
      timestamp: '2026-12-19T10:00:00.000Z',
      eventType: 'homepage_visit',
      module: 'Homepage',
      page: '/',
      userRole: 'ANONYMOUS',
      visitorHash: 'v1',
      sessionId: 's1',
      deviceCategory: 'desktop',
      status: 'success',
    },
    {
      id: 'e2',
      timestamp: '2026-12-19T10:02:00.000Z',
      eventType: 'login_success',
      module: 'Authentication',
      page: '/login/user',
      userRole: 'USER',
      userUid: 'pat-1',
      visitorHash: 'v1',
      sessionId: 's1',
      deviceCategory: 'desktop',
      status: 'success',
    },
    {
      id: 'e3',
      timestamp: '2026-12-19T10:05:00.000Z',
      eventType: 'preventive_generate',
      module: 'Preventive Healthcare',
      page: '/modules/preventive',
      userRole: 'USER',
      userUid: 'pat-1',
      visitorHash: 'v1',
      sessionId: 's1',
      deviceCategory: 'desktop',
      status: 'success',
    },
    {
      id: 'e4',
      timestamp: '2026-12-18T11:00:00.000Z',
      eventType: 'homepage_visit',
      module: 'Homepage',
      page: '/',
      userRole: 'ANONYMOUS',
      visitorHash: 'v1',
      sessionId: 's2',
      deviceCategory: 'mobile',
      status: 'success',
    },
    {
      id: 'e5',
      timestamp: '2026-12-19T11:30:00.000Z',
      eventType: 'risk_assessment_run',
      module: 'Health Risk Assessments',
      page: '/modules/risk',
      userRole: 'USER',
      userUid: 'pat-2',
      visitorHash: 'v2',
      sessionId: 's3',
      deviceCategory: 'mobile',
      status: 'success',
    },
  ];

  const result = aggregateAnalyticsEvents(events, {
    range: '7d',
    nowMs: now,
    totalRegisteredUsers: 2,
  });

  assert.equal(result.traffic.uniqueVisitors, 2);
  assert.equal(result.traffic.activeUsers, 2);
  assert.equal(result.traffic.returningVisitors, 1);
  assert.equal(result.traffic.loginSuccessCount, 1);
  assert.equal(result.traffic.avgSessionDurationSeconds, 300); // s1 lasted 5 minutes (300s)
  assert.equal(result.traffic.dau, 2);
  assert.equal(result.moduleRanking[0].events >= 2, true);
  assert.equal(result.retention.multiDayActiveUsers, 1);
});

test('resolveDateWindow supports custom date ranges', () => {
  const win = resolveDateWindow({ range: 'custom', start: '2026-12-01', end: '2026-12-10' });
  assert.equal(win.range, 'custom');
  assert.equal(win.startIso, '2026-12-01T00:00:00.000Z');
  assert.equal(win.endIso, '2026-12-10T23:59:59.999Z');
});
