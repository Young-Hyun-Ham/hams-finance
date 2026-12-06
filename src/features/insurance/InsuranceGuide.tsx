import guideFile from '../../../docs/보험-BOM-사용-가이드.md?url'
import type { ClaimSection } from './claims/claims'
import type { Section } from './bom/bomTypes'

const terms = [
  ['상품', '어떤 담보를 묶어 판매할지 정합니다.'],
  ['담보', '무엇을 보상할지 정합니다. 가입 한도는 가입금액의 상한입니다.'],
  ['요율', '보험료를 계산하는 비율입니다. 100bp는 1%입니다.'],
  ['계약', '가입 조건을 확정합니다. 차수는 최초 계약과 이후 변경을 구분합니다.'],
  ['정산', '청구한 금액에 수납 또는 환급을 기록하고 잔액을 확인합니다.'],
  ['사고 접수', '사고일에 유효한 계약 차수와 가입 담보를 선택합니다.'],
  ['심사', '손해액과 보상 가능액을 확인해 승인하거나 부지급을 확정합니다.'],
  ['보험금 지급', '가상 지급 참조번호로 부분 지급과 전액 취소를 기록합니다.'],
  ['회계', '거래의 근거와 계정별 차변·대변 분개 후보를 확인합니다.'],
] as const

export function InsuranceGuide({ navigate }: { navigate: (section: Section | ClaimSection | 'assets') => void }) {
  return <section className="insurance-guide" aria-labelledby="insurance-guide-title">
    <header className="insurance-guide-header">
      <h2 id="insurance-guide-title">보험 BOM 사용 가이드</h2>
      <a href={guideFile} download="보험-BOM-사용-가이드.md">상세 가이드 다운로드</a>
    </header>
    <p>BOM은 상품부터 회계까지 서로 연결된 업무 기록을 관리하는 체계입니다.
      객체 상세의 <strong>참조 대상</strong>과 <strong>사용 객체</strong>에서 앞뒤 업무로 이동할 수 있습니다.</p>
    <dl className="insurance-guide-terms">
      {terms.map(([term, meaning]) => <div key={term}>
        <dt>{term}</dt><dd>{meaning}</dd>
      </div>)}
    </dl>
    <h3>가상 재산보험으로 따라 하기</h3>
    <ol className="insurance-guide-steps">
      <li>
        <h4>계약 확정 <strong>청구 100,000원</strong></h4>
        <p><b>계약 → 신규 등록</b>에서 계약번호 <b>DEMO-CLAIM-01</b>, 시작일 2026-12-03, 종료일 2027-12-03을 입력합니다.
          <b> 가상 재산보험 v1</b>을 선택해 가입금액 10,000,000원을 입력하고, 보험료 미리보기로 100,000원을 확인합니다.
          <b>초안 저장</b> 후 계약 상세에서 <b>확정</b>을 누릅니다. 이미 사용한 번호라면 새 번호를 사용하고 다음 단계에서도 같은 번호를 선택합니다.</p>
        <button type="button" onClick={() => navigate('contracts')}>계약 화면 열기</button>
      </li>
      <li>
        <h4>사고 접수</h4>
        <p><b>사고 등록</b>을 누르고 사고번호 <b>ACC-DEMO-01</b>과 방금 확정한 계약번호를 입력하거나 선택합니다.
          사고일과 접수일은 모두 <b>2026-12-04</b>, 가입 담보는 <b>재산 손해</b>, 가상 사고 개요는 <b>창고 누수</b>로 입력한 뒤 <b>확정</b>을 누릅니다.</p>
        <button type="button" onClick={() => navigate('claims')}>사고 접수 화면 열기</button>
      </li>
      <li>
        <h4>심사 승인 <strong>250,000원</strong></h4>
        <p>같은 사고를 열고 <b>심사 작성</b>을 누릅니다. 심사일 <b>2026-12-05</b>, 손해액 <b>350,000원</b>, 승인액 <b>250,000원</b>,
          사유 <b>보상 제외 항목 100,000원 차감</b>을 입력합니다. 보상 가능액 350,000원을 확인하고 <b>확정</b>을 누릅니다.</p>
        <button type="button" onClick={() => navigate('assessments')}>심사 화면 열기</button>
      </li>
      <li>
        <h4>보험금 지급 <strong>잔액 0원</strong></h4>
        <p>같은 사고에서 <b>지급 등록</b>을 누릅니다. 참조번호 <b>PAY-DEMO-01</b>, 지급일 <b>2026-12-06</b>, 지급액 <b>150,000원</b>을 입력해 <b>확정</b>합니다.
          남은 100,000원은 참조번호 <b>PAY-DEMO-02</b>, 지급일 <b>2026-12-07</b>로 다시 지급해 잔액 0원을 확인합니다.</p>
        <button type="button" onClick={() => navigate('payments')}>보험금 지급 화면 열기</button>
      </li>
      <li>
        <h4>재무 원장에 전기</h4>
        <p><b>전기</b>는 보험 업무 기록을 재무 전표로 저장하는 동작입니다. <b>원장</b>은 전표가 쌓여 손익계산서와 재무상태표의 근거가 되는 장부입니다.</p>
        <p><b>회계 → 보험금 전기</b>에서 승인 250,000원, 12월 6일 지급 150,000원, 12월 7일 지급 100,000원 순으로 엽니다.
          각 건에서 전기일과 부서 <b>OPS</b>, 계정 코드를 확인하고 <b>전기 요청 검토 저장 → 전기·재시도</b>를 차례로 누릅니다.
          <b>전기 완료</b>가 표시된 뒤 다음 건으로 진행합니다.</p>
        <p>승인은 차변 <b>CLM-EXP</b>(보험금 비용), 대변 <b>CLM-PAYABLE</b>(보험금 미지급금)입니다.
          지급은 차변 <b>CLM-PAYABLE</b>, 대변 <b>101</b>(현금)입니다. 기존 원장에서 계정 오류가 나면 상세 가이드의 계정 등록 절차를 확인합니다.</p>
        <button type="button" onClick={() => navigate('accounting')}>회계 화면 열기</button>
      </li>
      <li>
        <h4>전표와 재무제표 확인</h4>
        <p>완료된 이벤트에서 <b>원장 대조 및 전표 열기</b>를 누릅니다. <b>전표 관리 → 2026-12 → 보험영업(OPS) → 전체 전표</b>에서 세 건을 확인합니다.
          다른 거래가 없다면 전기 전과 비교해 12월 보험금 비용은 250,000원 증가하고, 현금은 250,000원 감소하며, 미지급금 순증감은 0원입니다.</p>
      </li>
    </ol>
    <details>
      <summary>변액보험 자산관리 따라 하기</summary>
      <p>변액보험은 보험료 중 투자에 배정된 돈으로 펀드를 매수하고, 펀드 가격에 따라 평가액이 달라지는 보험입니다.
        <b> 좌수</b>는 펀드를 보유한 수량, <b>기준가</b>는 이 샘플에서 1좌의 가격, <b>환매</b>는 펀드를 팔아 계좌 현금으로 돌리는 작업입니다.</p>
      <ol className="insurance-guide-steps">
        <li><b>가상 계약 계좌 등록</b>을 눌러 <b>VA-DEMO-01</b>을 저장합니다.</li>
        <li><b>거래 등록 → 투자금 입금</b>에서 날짜 <b>2026-12-03</b>, 금액 <b>100,000원</b>을 저장합니다.</li>
        <li>같은 날짜에 <b>펀드 매수</b>로 <b>가상 채권형 펀드 80좌</b>를 저장합니다. 처음 기준가는 1좌 1,000원이므로 현금 20,000원과 펀드 평가액 80,000원이 남습니다.</li>
        <li><b>펀드 기준가 등록</b>에서 같은 펀드의 적용일 <b>2026-12-04</b>, 1좌 가격 <b>1,100원</b>을 저장합니다. 총 평가액이 <b>108,000원</b>으로 바뀝니다.</li>
        <li>같은 날짜에 <b>펀드 환매</b>로 <b>20좌</b>를 저장합니다. 현금 42,000원, 펀드 60좌가 남습니다. 계좌 밖으로 돈을 빼는 실습은 <b>현금 출금</b>을 선택합니다.</li>
      </ol>
      <p>가상 자산 계좌에서 잔액과 거래를 확인합니다. 재무 원장 전기는 보험금 업무 화면에서 진행합니다.</p>
      <button type="button" onClick={() => navigate('assets')}>변액보험 자산관리 열기</button>
    </details>
    <details>
      <summary>별도 연습 · 보험료 수납 및 수납 취소</summary>
      <ol className="insurance-guide-steps">
      <li>
        <h4>부분 수납 <strong>잔액 40,000원</strong></h4>
        <p><b>정산 → 신규 등록</b>에서 해당 청구를 선택합니다. 기준일 2026-12-03, 배정 금액 60,000원을 입력하고
          초안 저장 후 확정합니다.</p>
        <button type="button" onClick={() => navigate('settlements')}>정산 화면 열기</button>
      </li>
      <li>
        <h4>수납 취소 조정 <strong>잔액 50,000원</strong></h4>
        <p>같은 청구에 정산을 새로 등록합니다. <b>취소 조정할 원 정산</b>에서 60,000원 수납을 선택하고
          배정 금액 10,000원으로 저장·확정합니다.</p>
      </li>
      <li>
        <h4>회계 후보 검토</h4>
        <p>청구, 수납, 취소 조정 이벤트의 계정과 금액을 확인하고 <b>검토 완료</b>를 누릅니다.
          보험금 이벤트는 검토 후 이 화면에서 재무 원장에 전기할 수 있습니다.</p>
        <button type="button" onClick={() => navigate('accounting')}>회계 화면 열기</button>
      </li>
      </ol>
    </details>
    <details>
      <summary>기준정보 등록과 계약 변경·해지</summary>
      <ul>
        <li>담보를 등록·적용한 뒤 상품 초안에 연결합니다. 요율을 상품·담보 버전에 연결하고 상품을 적용합니다. 종료일은 적용 기간에서 제외합니다.</li>
        <li>최신 확정 계약에서 <b>변경 차수 작성</b>을 열어 조건을 바꾸거나, 효력일과 사유를 입력해 <b>해지</b>합니다.</li>
        <li>목록에서 기록을 찾을 수 없으면 검색어, 기준일, 계약 상태를 확인하세요.</li>
      </ul>
    </details>
  </section>
}
