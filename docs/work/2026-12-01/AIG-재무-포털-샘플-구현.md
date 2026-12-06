# AIG 재무 포털 샘플 구현

작성일 2026-12-01 (한국시간)

## 주요 변경사항

- [AIG 재무 포털 샘플 설계](../../history/2026-12-01/AIG-재무-포털-샘플-설계.md)에 따라 한국어 React 화면 두 개를 구현했다. 재무 요약과 지출 내역은 회계월·부서 선택을 공유한다. 지출 내역은 전표번호·계정과목·적요 검색과 전기일 기준 정렬을 제공한다.
- 가상 예산·지출 JSON을 읽고 필수 값, 날짜, 중복, 참조 관계, 안전한 정수 금액을 검증한다. 로딩, 오류와 재시도, 빈 조회, 검색 결과 없음 상태를 표시한다.
- 단일 진입 URL과 KRW 월별 부서 예산을 적용했다. 헤더에는 AIG 텍스트 제목과 샘플 데이터 안내를 사용했다.

## 변경 파일

- 화면 및 스타일 · `index.html`, `src/App.tsx`, `src/App.css`, `src/index.css`
- 재무 기능 · `src/features/finance/FinanceOverview.tsx`, `ExpenseList.tsx`, `financeTypes.ts`, `financeSelectors.ts`, `loadFinanceData.ts`
- 가상 데이터 · `public/data/finance-sample.json`
- 프로젝트 문서와 이력 · `README.md`, `AGENTS.md`, `CLAUDE.md`, `WORK_HISTORY.md`, 이 작업 기록

## DB 변경 여부

DB 변경 및 마이그레이션 없음. 개발 서버와 빌드 미리보기 모두 정적 JSON을 사용한다.

## 검증 결과

- `pnpm lint` 통과. Windows PowerShell 5.1에서 스크립트의 `&&` 구문을 처리할 수 없어 빌드는 TypeScript 검사와 Vite 빌드를 순서대로 직접 실행했다. 두 단계 모두 통과했고 `dist/data/finance-sample.json`이 원본과 일치했다.
- Node 검사에서 11월 전체 집계, 재무운영 2건·500만 원, 10월 빈 데이터, 예산 0원, 초과 집행, 전표가 없는 예산을 확인했다. 잘못된 부서 참조, 잘못된 전기일, 중복 키와 안전한 정수 범위를 벗어난 금액은 거부했다.
- Chrome에서 개발 서버와 빌드 미리보기의 첫 화면을 확인했다. 부서 필터 유지, 전표 정렬, 빈 검색 결과와 화면 전환 시 검색 초기화, 좁은 화면의 표 스크롤, 키보드 포커스 이동, JSON 요청 차단 후 오류 안내 및 재시도 복구를 확인했다.

## 미완료 사항

샘플 구현 범위에서 남은 항목은 없다. 실제 API·인증·권한, 승인된 브랜드 자산, 하위 경로 배포 설정은 후속 범위다.
