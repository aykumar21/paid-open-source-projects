/* Reproduction for issue 111158. Only fetch (the server) and Pusher delivery are faked. */
import '@libs/API';
import {cleanup, fireEvent, render, screen} from '@testing-library/react-native';
import ComposeProviders from '@components/ComposeProviders';
import OnyxListItemProvider from '@components/OnyxListItemProvider';
import TransactionPreviewContent from '@components/ReportActionItem/TransactionPreview/TransactionPreviewContent';
import applyOnyxUpdatesReliably from '@libs/actions/applyOnyxUpdatesReliably';
import {startSplitBill} from '@libs/actions/IOU/Split';
import OnyxUpdateManager from '@libs/actions/OnyxUpdateManager';
import PusherUtils from '@libs/PusherUtils';
import DynamicSplitBillDetailsPage from '@pages/iou/DynamicSplitBillDetailsPage';
import CONST from '@src/CONST';
import ONYXKEYS from '@src/ONYXKEYS';
import React from 'react';
import Onyx from 'react-native-onyx';
import getOnyxValue from '../utils/getOnyxValue';
import * as TestHelper from '../utils/TestHelper';
import waitForBatchedUpdatesWithAct from '../utils/waitForBatchedUpdatesWithAct';

jest.mock('@libs/API/writeWhenReady');
jest.mock('@libs/getReceiptsUploadFolderPath', () => ({__esModule: true, default: () => '/receipts'}));
jest.mock('@pages/inbox/report/withReportAndReportActionOrNotFound', () => ({__esModule: true, default: (c: unknown) => c}));
jest.mock('@components/ScreenWrapper', () => ({__esModule: true, default: ({children}: any) => children}));
jest.mock('@components/Header/composed/HeaderWithBackButtonAndTitle', () => ({__esModule: true, default: () => null}));
jest.mock('@hooks/useDynamicBackPath', () => ({__esModule: true, default: () => undefined}));
jest.mock('@react-navigation/native', () => ({...jest.requireActual<object>('@react-navigation/native'), useIsFocused: () => true, useNavigation: () => ({addListener: () => () => {}, navigate: () => {}}), useRoute: () => ({params: {}, name: 'x', key: 'x'}), useFocusEffect: () => {}}));
jest.mock('@hooks/useScreenBoundDynamicRoute', () => () => (s: string) => s);
jest.mock('@hooks/useScreenWrapperTransitionStatus', () => ({__esModule: true, default: () => ({didScreenTransitionEnd: true})}));
jest.mock('@hooks/useLocalize', () => jest.fn(() => ({translate: (k: string) => k, numberFormat: String, formatPhoneNumber: (p: string) => p, toLocaleDigit: (d: string) => d, localeCompare: (a: string, b: string) => a.localeCompare(b)})));

const ME = 3, OTHER = 1, REPORT = '1';
const TX = ONYXKEYS.COLLECTION.TRANSACTION;
let mockFetch: any;
const calls = (c: string) => mockFetch.mock.calls.filter((x: any) => String(x[0]).includes(`/api/${c}?`)).length;
const settle = async () => { for (let i = 0; i < 5; i++) { await waitForBatchedUpdatesWithAct(); } };
const getTx = async (): Promise<any> => Object.values((await getOnyxValue(TX as any)) ?? {}).find((t: any) => t?.reportID === CONST.REPORT.SPLIT_REPORT_ID);
const getAction = async (): Promise<any> => Object.values((await getOnyxValue(`${ONYXKEYS.COLLECTION.REPORT_ACTIONS}${REPORT}` as any)) ?? {}).find((a: any) => a?.actionName === 'IOU');
const scanFailed = (id: string) => ({onyxMethod: 'merge', key: `${TX}${id}`, value: {receipt: {state: CONST.IOU.RECEIPT_STATE.SCAN_FAILED}}});
const push = async (previousUpdateID: number, lastUpdateID: number, data: any[]) => {
    await applyOnyxUpdatesReliably({type: 'pusher', previousUpdateID, lastUpdateID, updates: [{eventType: 'onyxApiUpdate', data}]} as any).catch(() => {});
    await settle();
};
const start = async () => {
    startSplitBill({isFirstSplitInBatch: true, getCurrencyDecimals: TestHelper.getCurrencyDecimalsLocal, participants: [{accountID: OTHER, login: 'c@x.com'}], currentUserLogin: 'r@x.com', currentUserAccountID: ME,
        comment: '', currency: 'USD', existingSplitChatReportID: REPORT, receipt: {source: 'file://r.jpg', filename: 'r.jpg', state: 'SCANREADY'}, taxCode: '', taxAmount: 0, policyRecentlyUsedCurrencies: [],
        participantsPolicyTags: {}, formatPhoneNumber: TestHelper.formatPhoneNumber} as any);
    await settle();
};
const preview = async () => {
    cleanup();
    const [transaction, action] = [await getTx(), await getAction()];
    render(<ComposeProviders components={[OnyxListItemProvider]}><TransactionPreviewContent action={action} isWhisper={false} isHovered={false} chatReport={{reportID: REPORT} as any} report={undefined} policy={undefined}
        transaction={transaction} violations={[]} transactionRawAmount={0} offlineWithFeedbackOnClose={() => {}} containerStyles={[]} transactionPreviewWidth={303} isBillSplit areThereDuplicates={false}
        sessionAccountID={ME} walletTermsErrors={undefined} managerID={OTHER} ownerAccountID={ME} navigateToReviewFields={() => {}} routeName="Report" /></ComposeProviders>);
    await settle();
    const text: string[] = [];
    const walk = (n: any) => { if (typeof n === 'string') text.push(n); else if (Array.isArray(n)) n.forEach(walk); else if (n?.children) n.children.forEach(walk); };
    walk(screen.toJSON());
    return {scanning: text.includes('iou.receiptStatusTitle'), text, state: transaction?.receipt?.state, txErr: !!transaction?.errors, actErr: Object.values(action?.errors ?? {}).map((e: any) => e?.error ?? e)};
};
const details = async () => {
    cleanup();
    const action = await getAction();
    render(<ComposeProviders components={[OnyxListItemProvider]}>{React.createElement(DynamicSplitBillDetailsPage as any, {report: {reportID: REPORT, type: 'chat', chatType: 'group'}, reportAction: action, route: {params: {}}, navigation: {}})}</ComposeProviders>);
    await settle();
    const promisesScan = !!screen.queryByText('iou.automaticallyEnterExpenseDetails');
    if (screen.queryByText('common.showMore')) { fireEvent.press(screen.getByText('common.showMore')); }
    await settle();
    const text: string[] = [];
    const walk = (n: any) => { if (typeof n === 'string') text.push(n); else if (Array.isArray(n)) n.forEach(walk); else if (n?.children) n.children.forEach(walk); };
    walk(screen.toJSON());
    return {promisesScan, banner: text.includes('iou.receiptScanInProgressDescription'), amountScanning: text.includes('iou.receiptStatusTitle'), hasAmountRow: text.includes('iou.amount'), text};
};
const log = (name: string, v: unknown) => process.stdout.write(`\n@@ ${name}: ${JSON.stringify(v)}\n`);

beforeAll(() => {
    Onyx.init({keys: ONYXKEYS});
    OnyxUpdateManager();
    PusherUtils.subscribeToMultiEvent('onyxApiUpdate', ((d: any) => Onyx.update(d)) as any);
});
beforeEach(async () => {
    mockFetch = TestHelper.createGlobalFetchMock(); global.fetch = mockFetch;
    await Onyx.clear();
    await Onyx.multiSet({[ONYXKEYS.SESSION]: {accountID: ME, email: 'r@x.com', authToken: 'x'}, [ONYXKEYS.IS_LOADING_APP]: false, [ONYXKEYS.NETWORK]: {shouldFailAllRequests: false},
        [ONYXKEYS.ONYX_UPDATES_LAST_UPDATE_ID_APPLIED_TO_CLIENT]: 10, [`${ONYXKEYS.COLLECTION.REPORT}${REPORT}`]: {reportID: REPORT, type: 'chat', chatType: 'group', participants: {[ME]: {}, [OTHER]: {}}}} as any);
    await settle();
    mockFetch.mockAPICommand('StartSplitBill', () => ({previousUpdateID: 10, lastUpdateID: 11, onyxData: []}));
});

it('CONTROL: tool off, scan result arrives', async () => {
    await start();
    const before = await preview();
    const pendingDetails = await details(); log('control details pending', pendingDetails);
    expect(pendingDetails).toMatchObject({promisesScan: true, banner: true, amountScanning: true, hasAmountRow: true});
    await push(11, 12, [scanFailed((await getTx()).transactionID)]);
    const after = await preview();
    log('control before', before); log('control after', after);
    expect(before.scanning).toBe(true); expect(after.scanning).toBe(false); expect(after.state).toBe('SCANFAILED');
});

it('TOOL ON: scan result is dropped, then recovers once tool is off', async () => {
    await Onyx.merge(ONYXKEYS.NETWORK, {shouldFailAllRequests: true}); await settle();
    await start();
    const id = (await getTx()).transactionID;
    mockFetch.mockAPICommand('GetMissingOnyxMessages', () => ({previousUpdateID: 10, lastUpdateID: 12, onyxData: [scanFailed(id)]}));
    const failed = await preview();
    await push(11, 12, [scanFailed(id)]);
    const stuck = await preview();
    log('tool on, after failure', failed); log('tool on, after scan push', {...stuck, startCalls: calls('StartSplitBill'), missingCalls: calls('GetMissingOnyxMessages'), lastID: await getOnyxValue(ONYXKEYS.ONYX_UPDATES_LAST_UPDATE_ID_APPLIED_TO_CLIENT)});
    await Onyx.merge(ONYXKEYS.NETWORK, {shouldFailAllRequests: false}); await settle();
    log('tool off, nothing else', await preview());
    await push(12, 13, []);
    const rec = await preview(); log('tool off, next push', rec);
    expect(calls('StartSplitBill')).toBe(1); expect(stuck.state).toBe('SCANREADY'); expect(rec.state).toBe('SCANFAILED');
    expect(stuck.scanning).toBe(!process.env.FIXED);
});

it('SERVER REJECTS split with tool off', async () => {
    mockFetch.fail();
    await start();
    const r = await preview(); log('server reject', r);
    const d = await details(); log('server reject details', d);
    expect(d).toMatchObject({promisesScan: !process.env.FIXED, banner: !process.env.FIXED, amountScanning: !process.env.FIXED, hasAmountRow: true});
    expect(r.state).toBe('SCANREADY'); expect(r.scanning).toBe(!process.env.FIXED);
});
