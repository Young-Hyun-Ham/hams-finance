# hams-finance 개발 안내

프로젝트 공통 지침은 [AGENTS.md](AGENTS.md)를 따릅니다. 실행 명령과 로컬 저장 방식은 [README.md](README.md)를 참고합니다.

- Vite 앱은 재무 요약, 과목 관리, 전표 관리, 손익계산서, 재무상태표를 표시합니다. `useVouchers.ts`가 전표와 예산과목·계정과목에 공통 원장 상태를 제공합니다.
- 브라우저 원장 버전 4는 보험금 전표 출처와 원 전표를 기록합니다. 버전 1·2·3 이관과 과목 변경 제한은 저장소 변경 시 함께 확인합니다.
- 보험 기능의 진입점은 `src/features/insurance/InsuranceWorkspace.tsx`입니다. BOM 타입·명령·검증은 `bom/`에 있고, 저장소는 `src/backend/insurance/`의 별도 키를 사용합니다. 회계 후보 매핑과 검토는 `accounting/journal.ts`에서 처리합니다.
- 사고·심사·지급 규칙은 `claims/`에 있습니다. `App.tsx`에서 보험 회계와 재무 원장 전기 콜백을 연결합니다. 보험 저장 버전 2와 재무 원장은 별도 키를 사용하므로 재시도에서 이벤트 ID와 요청 내용을 대조합니다.
- 첫 실행 샘플 이관과 저장소 처리는 `src/backend/finance/`에 있습니다. 원장 계약을 수정할 때는 `financeValidation.ts`의 런타임 검증과 `financeSelectors.ts`, `financeStatements.ts`의 집계를 함께 확인합니다.
- 최신 구현 기록은 [WORK_HISTORY.md](WORK_HISTORY.md)에서 확인합니다.
