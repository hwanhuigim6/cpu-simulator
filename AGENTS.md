# 8비트 CPU 시뮬레이터

컴퓨터 구조를 처음 배우는 학생이 어셈블리를 한 줄씩 실행하며 레지스터, 메모리, 스택의 변화를 읽는 웹 앱이다.
이 파일은 작업 규칙과 CPU 명세의 기준이다. 코드와 이 문서가 다르면 먼저 사용자에게 알린다.

## 현재 상태

- 학습용 CPU의 명령어는 41개다. 실습 31개를 아홉 개념으로 묶었다. 예측과 피드백, 실제 x86과의 비교, 실행 기록, 플래그 설명, 호출 흐름, 계산기, 단일 HTML 빌드가 있다.
- 실습은 장이나 단원이 아니라 개념으로 나눈다.
- 프로젝트 규칙은 수정본을 기준으로 한다. 실기기 확인, 커밋, 배포는 사용자가 한다.
- 일부러 넣지 않은 것: 명령어 도움말, 중단점, 다른 언어. 진수는 레지스터 화면을 바꾸지 않고 계산기에서만 변환한다. 넣으려면 먼저 사용자와 범위를 정한다.

## 작업 규칙

- 사용자가 요청한 것만 한다. 요청하지 않은 기능을 미리 넣지 않는다.
- 기술은 Next.js, TypeScript, Tailwind CSS, Vitest다. 서버, DB, 로그인, 외부 AI 호출은 쓰지 않는다.
- 새 라이브러리는 이유와 대안을 설명하고 승인을 받은 뒤에 넣는다.
- CPU 로직은 `src/lib/cpu`에 화면과 분리된 순수 함수로 둔다. React를 가져오지 않는다.
- 사용자가 입력한 코드를 `eval`이나 `new Function`으로 실행하지 않는다.
- 비직관적인 부분에는 이유를 알려 주는 한국어 주석을 짧게 단다.
- 작업이 끝나면 `npm test`, `npm run lint`, `npm run build`, `node scripts/offline.mjs`를 실제로 실행하고 결과를 보고한다. 실행하지 못한 것은 못 했다고 쓴다.
- 커밋과 배포는 사용자가 한다.

## CPU 명세

| 대상 | 규칙 |
| --- | --- |
| R0~R3 | 8비트, 0~255. 저장할 때 아래 8비트만 남긴다. 부호 있는 해석은 −128~127이다. |
| 메모리 | 256칸, 처음에는 모두 0이다. [10], [R1], [R1+R2], [SP], [SP+1]을 지원한다. 계산한 주소가 255보다 크면 오류다. |
| SP | 빈 상태는 256이다. PUSH는 한 칸 줄이고 저장하며 POP은 읽은 뒤 한 칸 늘린다. |
| PC | 다음에 실행할 명령의 0부터 시작하는 번호다. 빈 줄, 주석과 이름표는 제외한다. |
| Z | 8비트 결과가 0인지 나타낸다. x86의 ZF에 해당한다. |
| CF | 덧셈의 자리올림, 뺄셈의 빌림, 이동·회전에서 마지막으로 빠져나온 비트다. 곱셈 규칙은 아래 표를 따른다. |

D는 레지스터 또는 메모리, S는 레지스터·숫자·메모리 중 하나다. 두 피연산자가 모두 메모리이면 오류다. R은 R0~R3 중 하나다. 이름표와 명령어는 대소문자를 구분하지 않는다.

| 형식 | 동작 | Z와 CF |
| --- | --- | --- |
| MOV D, S | S를 D에 복사 | 유지 |
| ADD / ADC D, S | D에 S를 더한다. ADC는 이전 CF도 더한다. | 둘 다 갱신 |
| SUB / SBB D, S | D에서 S를 뺀다. SBB는 이전 CF도 뺀다. | 둘 다 갱신 |
| CMP D, S | D − S를 계산하고 저장하지 않는다. | 둘 다 갱신 |
| AND / OR / XOR D, S | 비트 단위 논리 연산 | Z 갱신, CF 0 |
| TEST D, S | AND 결과를 저장하지 않는다. | Z 갱신, CF 0 |
| NOT D | 모든 비트를 뒤집는다. | 유지 |
| CLC / STC | CF를 0 또는 1로 설정 | Z 유지 |
| SHL / SHR / SAR D, n | 왼쪽, 오른쪽 논리 이동, 오른쪽 산술 이동 | 둘 다 갱신 |
| SHLD / SHRD D, R, n | 밀어서 생긴 자리에 R의 상위 또는 하위 비트를 복사하는 8비트 모형 | 둘 다 갱신 |
| ROL / ROR / RCL / RCR D, n | 회전한다. RCL과 RCR은 CF까지 포함한다. | Z 유지, CF 갱신 |
| CBW | R0의 부호를 R1에 확장한다. | 유지 |
| MUL / IMUL D | R0과 D의 전체 곱을 R1:R0에 쓴다. | 부호 없는 또는 부호 있는 8비트 범위를 벗어나면 CF 1 |
| DIV / IDIV D | R1:R0 전체를 D로 나눠 몫은 R0, 나머지는 R1에 쓴다. | 모형에서 이전 값 유지 |
| JMP / JZ / JNZ 이름표 | 항상, Z 1, Z 0일 때 각각 이동 | 유지 |
| JC / JB / JNC / JAE 이름표 | JC와 JB는 CF 1, JNC와 JAE는 CF 0이면 이동 | 유지 |
| JA / JBE 이름표 | JA는 CF와 Z가 둘 다 0일 때, JBE는 둘 중 하나라도 1일 때 이동 | 유지 |
| PUSH 값 / POP R | 레지스터나 숫자를 넣거나 레지스터로 꺼낸다. | 유지 |
| CALL 이름표 / RET / RET n | 다음 PC를 스택에 저장하고 호출한다. RET는 복귀 주소를 꺼낸 뒤 선택적으로 인수 n바이트를 정리한다. | 유지 |
| HLT | PC를 하나 늘린 뒤 끝낸다. | 유지 |

- 이동·회전 횟수는 0~7이다. 0이면 값과 플래그가 모두 유지된다. RCL과 RCR은 한 칸마다 CF를 교체한다.
- x86에서 정의되지 않는 곱셈 직후 ZF와 나눗셈 직후 ZF·CF는 이 모형에서만 이전 값을 표시한다. 실제 x86 코드에서는 해당 값에 의존하지 않는다.
- 나눗셈은 0을 향해 몫을 자른다. 제수가 0이거나 몫이 8비트 범위를 넘으면 오류다. 높은 바이트를 자동으로 초기화하지 않는다.
- CALL의 복귀 주소가 255를 넘거나, RET의 복귀 주소가 프로그램 끝을 넘거나, 인수 정리량이 스택 크기를 넘으면 오류다. 프로그램 끝과 같은 복귀 주소는 정상 종료다.

## 확정한 세부 규칙 (2026.12.30)

1. 레지스터와 PC는 0, Z와 CF는 꺼짐으로 시작한다. 행 번호는 1부터, PC는 0부터 센다. PC와 SP에는 8비트 순환을 적용하지 않는다.
2. 숫자와 직접 주소는 0~255의 10진 정수로만 쓴다. 음수와 범위를 넘는 수는 그 행의 오류다.
3. 이름표는 대소문자를 구분하지 않는다. 중복되거나 대상이 없으면 그 행의 오류다. 뒤에 나오는 이름표도 쓸 수 있다.
4. HLT도 한 단계로 세고 PC를 1 늘린 뒤 종료한다. HLT가 없어도 마지막 명령어를 지나면 종료한다. 명령어가 없으면 실행할 수 없다.
5. POP은 메모리 값을 지우지 않는다. 스택은 메모리의 `SP~255` 칸이다.
6. 문법 오류가 있으면 실행하지 않는다. 실행 중 오류가 나면 직전 상태를 그대로 둔다. 실패한 단계는 횟수와 기록에 넣지 않는다.
7. 자동 실행은 시작할 때마다 10,000단계까지만 한다. 10,000번째에 프로그램이 끝나면 정상 종료로 본다. 되돌리기 기록은 최대 1,000개다.
8. 자동 실행 속도는 초당 1, 2, 10단계와 '최대'다. '최대'는 16ms마다 200단계씩 나눠 실행해 멈춤 버튼이 바로 반응하게 한다.
9. CPU 상태에는 처음부터 레지스터, 메모리, PC, SP, Z, CF, 종료 여부를 모두 넣는다. `calls`는 어느 스택 칸이 복귀 주소인지 화면에 알려 주기 위한 기록이며, 실행 결과를 정하는 데 쓰지 않는다. 각 명령어는 원본 행 번호를 가진다.
10. 이름표는 영문자나 `_`로 시작하고 영문자, 숫자, `_`만 쓴다. 명령어나 레지스터(SP 포함)와 같은 이름은 그 행의 오류다.
11. 편집기는 새 라이브러리 없이 `textarea`로 만든다.
12. 공유 주소에는 코드만 담는다(`#code=` 뒤에 UTF-8을 base64url로 바꿔 넣음). 코드는 4,000바이트까지다. 주소를 열어도 자동으로 실행하지 않는다. 주소가 잘못되면 지금 코드를 그대로 둔다. 로컬 HTML은 주소 대신 코드 자체를 복사한다.
13. 예제나 공유 주소로 코드를 바꿀 때, 사용자가 고친 코드가 있으면 먼저 물어본다.
14. 명령의 주소는 PC와 같은 0부터 시작하는 번호다. 코드에 CALL이 있을 때만 주소 열과 호출 흐름을 그린다.
15. SF와 OF는 계산기에만 있다. CPU의 플래그는 Z와 CF뿐이다. 계산기의 플래그 네 개는 실제 x86과 같아야 한다.

## 디자인 (2026.12.30 사용자가 선택)

- 밝은 화면은 교과서다. 흰 종이, 다음 줄은 노란 형광펜, 바뀐 값은 빨간 펜 동그라미와 `5 → 4` 메모로 표시한다.
- 어두운 화면은 VS Code 같은 검은 코드 편집기다. 구조는 밝은 화면과 같고 색만 다르다.
- 코드 줄에만 색칠을 한다. 명령어, 레지스터, 숫자, 주석의 색이 다르고, 쓸 수 없는 단어는 색칠하지 않는다. 안내 문장과 상태 화면은 색칠하지 않는다.
- 새 명령어나 문법을 만들면 `src/lib/highlight.ts`에도 추가한다.
- 처음에는 기기 설정을 따르고, 버튼으로 고르면 그 선택을 기억한다.
- 색은 `src/app/globals.css`의 변수로만 쓴다. 컴포넌트에 색 값을 직접 적지 않는다. 새 색은 밝은 값과 어두운 값을 함께 정한다.
- 글꼴은 코드와 숫자까지 모두 맑은 고딕이다. 맑은 고딕이 없는 기기에서는 그 기기의 한글 고딕을 쓴다. 외부 글꼴은 받지 않는다.
- 맑은 고딕은 글자마다 폭이 다르다. 편집기의 두 층(색칠한 글자, 투명한 입력창)은 글꼴, 크기, 굵기, 커닝 설정이 같아야 위치가 맞는다.
- 색만으로 뜻을 전하지 않는다. "다음 줄", "오류", 이전 값처럼 글자를 함께 쓴다.
- 레지스터는 2진수 여덟 칸과 10진수를 함께 보여 준다.
- 아직 없는 기능의 버튼은 그리지 않는다.
- 이전/다음 버튼과 실행 버튼은 실습을 넘겨도 움직이지 않는다. 길이가 변하는 제목은 앞뒤 버튼 뒤에 한 줄로 두고, 스크롤바 자리는 늘 비워 둔다. 계산기의 탭과 닫기 버튼도 탭을 바꿀 때 움직이지 않는다.
- 움직임은 이미 바뀐 결과 위에 그리는 그림일 뿐이다. 애니메이션이 끝나기를 기다려 값을 바꾸지 않는다. 초당 10단계 이상, 되돌리기, 움직임 줄이기 설정에서는 보여 주지 않는다.

## 파일 구조

- `src/lib/cpu/types.ts`: 명령어, 상태, 오류의 자료형
- `src/lib/cpu/state.ts`: 처음 상태, 8비트 변환
- `src/lib/cpu/parser.ts`: 글자를 명령어 목록으로 바꾸는 `parse`
- `src/lib/cpu/alu.ts`, `operands.ts`, `syntax.ts`: 연산·분기, 주소 읽기와 쓰기, 공통 문법
- `src/lib/cpu/executor.ts`: 명령어 하나를 실행하는 `step`
- `src/lib/simulator.ts`: 편집, 한 단계, 되돌리기, 자동 실행이 화면 상태를 어떻게 바꾸는지 정한 순수 함수
- `src/lib/explain.ts`: 방금 실행한 명령을 한국어 문장과 짧은 메모로 바꾸는 순수 함수
- `src/lib/flags.ts`: Z와 CF가 왜 그 값인지 설명하는 순수 함수
- `src/lib/calls.ts`: 실행 주소, 복귀 주소, 쌓인 호출을 찾는 순수 함수
- `src/lib/number.ts`: 진수 변환과 플래그 계산을 하는 순수 함수
- `src/lib/flight.ts`: 값이 어디에서 어디로 옮겨졌는지 찾는 순수 함수
- `src/lib/share.ts`: 코드를 공유 주소로 바꾸고 되돌리는 순수 함수
- `src/lib/highlight.ts`: 코드 한 줄을 색칠할 조각으로 나누는 순수 함수
- `src/lib/theme.ts`: 저장한 테마를 화면을 그리기 전에 적용하는 코드
- `src/examples/programs.ts`: 개념별 실습, x86과의 비교, 결과 예측과 해설. 순서를 바꿀 때는 앞에서 배운 명령만 쓰는지 확인한다
- `src/hooks/useSimulator.ts`: 위의 함수를 React 상태와 타이머로 연결
- `src/hooks/useFlight.ts`: 옮겨진 값이 날아가는 애니메이션
- `src/components/Simulator.tsx`: 전체 배치
- `src/components/Lessons.tsx`, `ConceptNotes.tsx`: 실습 선택, 예측, x86 비교, 문자 버퍼와 배열
- `src/lib/trace.ts`, `src/components/HistoryPanel.tsx`: 명령별 기록과 이동·회전 중간값
- `src/hooks/useProgram.ts`: 예제 변경 확인, 주소 공유와 코드 복사
- `scripts/offline.mjs`, `offline.tsx`: Next.js에서 쓰는 UI를 단일 HTML로 묶는 오프라인 빌드
- `src/components/ControlBar.tsx`: 한 단계, 되돌리기, 실행, 처음으로 버튼
- `src/components/StepGuide.tsx`: 설명 문장, 다음 줄, 오류와 첫 사용법
- `src/components/NoticeBar.tsx`: 공유 결과를 알리는 줄
- `src/components/CodeEditor.tsx`: 행 번호, 색칠, 형광펜, 오류 표시가 있는 편집기
- `src/components/RegisterPanel.tsx`, `MemoryPanel.tsx`, `StackPanel.tsx`: CPU 상태 표시
- `src/components/CallPanel.tsx`: 호출 흐름
- `src/components/Calculator.tsx`: 진수 변환과 플래그 계산기
- `src/app/globals.css`, `workspace.css`, `tools.css`: 색과 글꼴, 기본 화면, 플래그 설명·호출 흐름·계산기의 모양
- `src/components/ThemeToggle.tsx`: 밝은 화면과 어두운 화면 전환

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
