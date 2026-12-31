import type { CpuState, RegisterName } from "@/lib/cpu/types";
import { FLAGS, type FlagName } from "@/lib/flags";

export type Goal = RegisterName | FlagName | "SP";
export type Concept =
  | "값과 메모리"
  | "조건과 반복"
  | "스택과 호출"
  | "비트 마스크"
  | "시프트와 회전"
  | "곱셈과 나눗셈"
  | "자리올림과 빌림"
  | "배열과 문자"
  | "재귀";
export type Example = {
  id: string;
  concept: Concept;
  name: string;
  /** 실제 x86과 같은 점, 다른 점 */
  bridge: string;
  /** 같은 동작을 x86이나 C로 쓴 코드 */
  compare?: { title: "x86으로 쓰면" | "C로 쓰면"; code: string };
  code: string;
  hint: string;
  goal: Goal;
  answer: number;
  why: string;
};

/** 개념별로 묶은 연습이다. 앞에서 배운 명령을 뒤에서 다시 쓰므로 순서를 바꿀 때 주의한다. */
export const EXAMPLES: readonly Example[] = [
  {
    id: "add", concept: "값과 메모리", name: "두 수 더하기",
    bridge: "x86의 ADD와 피연산자 순서가 같습니다. 여기에서는 두 레지스터가 모두 8비트이므로 255를 넘으면 아래 8비트만 남습니다.",
    code: `MOV R0, 7
MOV R1, 5
ADD R0, R1
HLT`,
    hint: "ADD는 첫 번째 피연산자에 합을 저장합니다.",
    goal: "R0", answer: 12, why: "R0에 7 + 5가 저장되고 R1은 5로 남습니다.",
  },
  {
    id: "memory", concept: "값과 메모리", name: "메모리에 저장하고 읽기",
    bridge: "x86에서 [ESI]로 메모리를 읽는 간접 주소 지정을 [R1]로 옮겼습니다. 메모리 한 칸은 1바이트입니다.",
    code: `MOV R1, 10
MOV [10], 42
MOV R2, [R1] ; R1이 가리키는 칸 읽기
HLT`,
    hint: "대괄호 안에 있는 숫자는 메모리 주소입니다. R1의 값과 그 주소에 든 값을 구분해 보세요.",
    goal: "R2", answer: 42, why: "[R1]과 [10]은 같은 칸입니다. R2에는 그 칸의 값 42가 복사됩니다.",
  },
  {
    id: "data", concept: "값과 메모리", name: "데이터에 이름 붙이기",
    bridge: "MASM에서 데이터를 만드는 문법과 같습니다. 숫자는 0Ah 같은 16진수나 1010b 같은 2진수로 써도 됩니다.",
    compare: {
      title: "C로 쓰면",
      code: `unsigned char nums[] = {10, 20, 30};
R0 = nums[0] + nums[2];`,
    },
    code: `.data
nums BYTE 10, 20, 30
COUNT = LENGTHOF nums

.code
MOV R0, nums ; 첫 번째 값
ADD R0, nums+2 ; 세 번째 값
MOV R1, OFFSET nums ; 주소
MOV R2, COUNT
HLT`,
    hint: "nums는 그 칸에 든 값이고 OFFSET nums는 칸의 주소입니다. nums+2는 어느 칸일까요?",
    goal: "R0", answer: 40, why: "첫 번째 값 10에 두 칸 뒤의 30을 더합니다. nums+2는 값이 아니라 주소에 2를 더한 것입니다.",
  },
  {
    id: "sum", concept: "조건과 반복", name: "5부터 1까지 더하기",
    bridge: "x86에는 ECX를 1 줄이고 0이 아니면 되돌아가는 LOOP 명령이 있습니다. 여기에서는 감소와 분기를 SUB와 JNZ 두 줄로 나눴습니다. LOOP와 달리 SUB는 플래그를 바꿉니다.",
    code: `MOV R0, 0 ; 합계
MOV R1, 5 ; 더할 수
again:
ADD R0, R1
SUB R1, 1
JNZ again ; 0이 아니면 반복
HLT`,
    hint: "JNZ 직전의 SUB가 ZF를 바꿉니다. R1이 0이 될 때까지 R0에 더해 보세요.",
    goal: "R0", answer: 15, why: "R0에 5, 4, 3, 2, 1을 차례로 더합니다. 마지막 SUB에서 ZF가 1이 되어 반복이 끝납니다.",
  },
  {
    id: "loop", concept: "조건과 반복", name: "LOOP로 반복 줄이기",
    bridge: "x86의 LOOP는 ECX를 횟수로 씁니다. 여기에서는 R3이 그 역할을 합니다. LOOP는 플래그를 바꾸지 않습니다. R3이 0일 때 시작하면 255로 넘어가 256번 반복하므로 주의하세요.",
    compare: {
      title: "x86으로 쓰면",
      code: `mov al, 0
mov ecx, 6
again:
add al, cl
loop again`,
    },
    code: `MOV R0, 0
MOV R3, 6 ; 반복할 횟수
again:
ADD R0, R3
LOOP again ; R3을 1 줄이고 0이 아니면 반복
HLT`,
    hint: "LOOP는 R3을 먼저 1 줄인 다음 0인지 봅니다. ADD는 어떤 값으로 몇 번 실행될까요?",
    goal: "R0", answer: 21, why: "R3이 6, 5, 4, 3, 2, 1일 때 한 번씩 더합니다. 0이 되면 되돌아가지 않습니다.",
  },
  {
    id: "while", concept: "조건과 반복", name: "WHILE의 반복 조건 검사",
    bridge: "x86의 INC 대신 ADD로 1을 더합니다. 그런 다음 루프의 처음으로 돌아가 CMP로 다시 플래그를 설정합니다.",
    compare: {
      title: "C로 쓰면",
      code: `while (R0 < R1) {
    R0 = R0 + 1;
}`,
    },
    code: `MOV R0, 2
MOV R1, 5
top: CMP R0, R1
JAE done
ADD R0, 1
JMP top
done: HLT`,
    hint: "JAE는 부호 없는 비교에서 왼쪽이 크거나 같으면 점프합니다. 본문 실행 전에 어떤 조건을 검사할까요?",
    goal: "R0", answer: 5, why: "2에서 시작해 세 번 증가한 뒤 5 ≥ 5가 되어 반복을 끝냅니다.",
  },
  {
    id: "and", concept: "조건과 반복", name: "AND 조건의 단축 평가",
    bridge: "부호 없는 수로 비교합니다. x86에서도 조건을 뒤집은 점프로 본문을 건너뛰는 방식은 같습니다.",
    compare: {
      title: "C로 쓰면",
      code: `if (R0 > R1 && R1 > R2) {
    R3 = 1;
}`,
    },
    code: `MOV R0, 3
MOV R1, 3
MOV R2, 2
CMP R0, R1
JBE done
CMP R1, R2
JBE done
MOV R3, 1
done: HLT`,
    hint: "R0 > R1과 R1 > R2가 모두 참이어야 합니다. 첫 비교에서 두 값이 같으면 어느 행으로 갈까요?",
    goal: "R3", answer: 0, why: "3 > 3이 거짓이라 JBE가 두 번째 비교와 대입을 모두 건너뜁니다.",
  },
  {
    id: "or", concept: "조건과 반복", name: "OR 조건의 단축 평가",
    bridge: "바로 앞 실습과 입력이 같습니다. 첫 번째 점프의 조건과 도착점이 바뀌며, 실제로 거친 행은 실행 기록에서 비교할 수 있습니다.",
    compare: {
      title: "C로 쓰면",
      code: `if (R0 > R1 || R1 > R2) {
    R3 = 1;
}`,
    },
    code: `MOV R0, 3
MOV R1, 3
MOV R2, 2
CMP R0, R1
JA yes
CMP R1, R2
JBE done
yes: MOV R3, 1
done: HLT`,
    hint: "R0 > R1과 R1 > R2 중 하나만 참이면 됩니다. 첫 비교가 거짓일 때 AND 예제와 무엇이 다를까요?",
    goal: "R3", answer: 1, why: "3 > 3은 거짓이라 두 번째 비교를 합니다. 3 > 2가 참이므로 JBE를 지나 대입합니다.",
  },
  {
    id: "signed", concept: "조건과 반복", name: "같은 두 수를 JA와 JG로 비교하기",
    bridge: "x86에서도 CMP는 하나뿐입니다. 부호 없는 수를 비교했으면 JA와 JB, 부호 있는 수를 비교했으면 JG와 JL을 씁니다. 어느 쪽인지는 코드를 쓰는 사람이 정합니다.",
    compare: {
      title: "C로 쓰면",
      code: `(unsigned char)200 > (unsigned char)100 // 참
(signed char)200 > (signed char)100 // 거짓, 200은 -56`,
    },
    code: `MOV R0, 200
MOV R1, 100
CMP R0, R1
JA above ; 부호 없는 비교
JMP second
above: MOV R2, 1
second: CMP R0, R1
JG greater ; 부호 있는 비교
HLT
greater: MOV R3, 1
HLT`,
    hint: "200의 맨 앞 비트는 1입니다. 부호 있는 수로 읽으면 몇일까요?",
    goal: "R3", answer: 0, why: "부호 없이 보면 200이 커서 JA는 이동합니다. 부호 있게 보면 200은 −56이라 JG는 이동하지 않습니다.",
  },
  {
    id: "swap", concept: "스택과 호출", name: "스택으로 두 값 바꾸기",
    bridge: "32비트 x86에서 32비트 레지스터를 PUSH하면 ESP가 4 줄어듭니다. 이 CPU는 한 칸이 1바이트라 SP가 1 줄어듭니다.",
    code: `MOV R0, 7
MOV R1, 42
PUSH R0
PUSH R1
POP R0
POP R1
HLT`,
    hint: "두 번째 PUSH로 들어간 값이 먼저 나옵니다. POP 직전의 SP를 보세요.",
    goal: "R1", answer: 7, why: "첫 POP은 42를 R0에, 다음 POP은 7을 R1에 넣습니다. SP는 256으로 돌아옵니다.",
  },
  {
    id: "call", concept: "스택과 호출", name: "프로시저 호출과 복귀",
    bridge: "x86의 EIP에 해당하는 값이 PC입니다. 여기에서는 0부터 세는 명령 번호를 주소로 씁니다. x86의 주소는 명령의 길이만큼 늘어나서, 아래처럼 5바이트짜리 CALL 다음 명령의 주소가 복귀 주소로 저장됩니다.",
    compare: {
      title: "x86으로 쓰면",
      code: `00401000  call twice
00401005  add eax, 1 ; 복귀 주소는 00401005`,
    },
    code: `MOV R0, 4
CALL twice
ADD R0, 1
HLT

twice:
ADD R0, R0
RET`,
    hint: "CALL은 다음 명령의 주소를 스택에 넣습니다. RET가 그 주소로 돌아간 뒤 어떤 덧셈이 남을까요?",
    goal: "R0", answer: 9, why: "twice에서 4를 두 배로 만든 뒤 주소 2번으로 돌아와 1을 더합니다.",
  },
  {
    id: "nested", concept: "스택과 호출", name: "중첩 호출에서 레지스터 보존하기",
    bridge: "MASM에서 USES를 쓰면 어셈블러가 레지스터를 저장하고 복원하는 명령을 만들어 줍니다. 여기에서는 그 명령을 PUSH와 POP으로 직접 썼습니다.",
    code: `MOV R0, 4
MOV R2, 7
CALL outer
HLT
outer: PUSH R2
MOV R2, 3
CALL inner
POP R2
RET
inner: ADD R0, R2
RET`,
    hint: "복귀 주소와 보관한 R2가 같은 스택에 들어갑니다. 안쪽 RET 뒤 스택 맨 위를 확인하세요.",
    goal: "R2", answer: 7, why: "안쪽 RET가 복귀 주소를 먼저 꺼냅니다. 이어지는 POP은 원래 R2의 값 7을 복원합니다.",
  },
  {
    id: "params", concept: "스택과 호출", name: "스택 인수로 두 수 더하기",
    bridge: "x86에서는 EBP를 저장한 뒤 EBP를 기준으로 인수를 읽는 경우가 많습니다. 여기에는 EBP가 없어서 SP에 복귀 주소가 있고 SP+1, SP+2에 인수가 있습니다. RET 2가 인수를 정리합니다.",
    compare: {
      title: "x86으로 쓰면",
      code: `push 6
push 5
call AddTwo ; 결과는 EAX

AddTwo:
mov eax, [esp+4] ; 인수마다 4바이트
add eax, [esp+8]
ret 8`,
    },
    code: `PUSH 6 ; 두 번째 인수
PUSH 5 ; 첫 번째 인수
CALL AddTwo
MOV [10], R0
HLT
AddTwo:
MOV R0, [SP+1]
ADD R0, [SP+2]
RET 2`,
    hint: "CALL 직후 맨 위 한 칸에는 복귀 주소가 있습니다. 그 아래 두 칸을 읽어 보세요.",
    goal: "R0", answer: 11, why: "첫 번째 인수 5와 두 번째 인수 6을 더합니다. RET 2가 복귀 주소와 인수 두 칸을 모두 꺼냅니다.",
  },
  {
    id: "pushf", concept: "스택과 호출", name: "PUSHF로 플래그 보관하기",
    bridge: "x86의 PUSHF는 플래그 레지스터를 통째로 스택에 넣습니다. 여기에서는 네 플래그를 한 바이트로 묶어 넣습니다. 다른 계산을 하는 동안 비교 결과를 지킬 때 씁니다.",
    code: `MOV R0, 5
CMP R0, 5
PUSHF ; 비교 결과를 보관
ADD R0, 1 ; 플래그가 바뀜
POPF ; 비교 결과를 되돌림
JE same
HLT
same: MOV R1, 1
HLT`,
    hint: "ADD 바로 뒤에는 ZF가 0입니다. JE가 보는 ZF는 어느 때의 값일까요?",
    goal: "R1", answer: 1, why: "POPF가 CMP 직후의 ZF 1을 되돌려 놓아서 JE가 이동합니다.",
  },
  {
    id: "upper", concept: "비트 마스크", name: "비트 5를 지워 대문자로 바꾸기",
    bridge: "x86에서는 문자와 16진수를 그대로 쓸 수 있습니다. 여기에서는 10진수 97과 223으로 적었습니다. AL에 해당하는 레지스터는 R0입니다.",
    compare: {
      title: "x86으로 쓰면",
      code: `mov al, 'a'
and al, 0DFh ; 223`,
    },
    code: `MOV R0, 97 ; 문자 a
AND R0, 223
HLT`,
    hint: "97과 223을 8비트로 표현해 보세요. 오른쪽에서 여섯 번째 비트만 0으로 만드는 마스크입니다.",
    goal: "R0", answer: 65, why: "97에서 비트 5의 자릿값 32를 빼면 대문자 A의 코드인 65가 됩니다.",
  },
  {
    id: "test", concept: "비트 마스크", name: "TEST로 홀짝 판별하기",
    bridge: "TEST는 AND처럼 계산하지만 결과를 저장하지 않습니다. 마스크를 바꾸면 다른 비트도 같은 방법으로 검사할 수 있습니다.",
    code: `MOV R0, 13
TEST R0, 1
JZ even
MOV R1, 1 ; 홀수
JMP done
even: MOV R1, 2
done: HLT`,
    hint: "TEST는 AND 결과로 ZF를 정하고 CF를 지웁니다. R0에는 결과를 쓰지 않습니다. 마지막 비트에 주목하세요.",
    goal: "R1", answer: 1, why: "13의 마지막 비트가 1이므로 ZF는 0입니다. JZ를 지나 홀수 경로로 진행합니다.",
  },
  {
    id: "fast", concept: "시프트와 회전", name: "SHL로 빠르게 곱하기",
    bridge: "R0은 한 칸, R1은 두 칸 이동해 결과를 나란히 비교합니다. 레지스터 이름만 바꾸면 x86에서도 같은 코드입니다.",
    compare: {
      title: "x86으로 쓰면",
      code: `mov al, 5
mov bl, 5
shl al, 1
shl bl, 2`,
    },
    code: `MOV R0, 5
MOV R1, 5
SHL R0, 1
SHL R1, 2
HLT`,
    hint: "한 칸 왼쪽으로 이동할 때마다 각 비트의 자릿값은 두 배가 됩니다.",
    goal: "R1", answer: 20, why: "R1은 5 → 10 → 20으로 변합니다. 두 칸 이동은 4를 곱하는 효과가 있습니다.",
  },
  {
    id: "right", concept: "시프트와 회전", name: "SHR과 SAR 비교하기",
    bridge: "같은 8비트를 R0과 R1에 넣어 SHR과 SAR을 비교합니다. 216은 부호 있는 8비트로 읽으면 −40입니다.",
    code: `MOV R0, 216 ; 부호를 읽으면 -40
MOV R1, R0
SHR R0, 2
SAR R1, 2
HLT`,
    hint: "SHR은 왼쪽을 0으로, SAR은 부호 비트로 채웁니다. 답은 0~255의 저장값으로 적으세요.",
    goal: "R1", answer: 246, why: "SAR 결과 11110110은 부호 있는 값으로 −10, 저장값으로 246입니다. SHR 결과는 54입니다.",
  },
  {
    id: "rotate", concept: "시프트와 회전", name: "ROL과 RCL 비교하기",
    bridge: "ROL과 RCL을 같은 입력에 적용합니다. STC로 RCL 직전의 CF를 지정합니다. x86과 마찬가지로 회전은 ZF를 바꾸지 않습니다.",
    code: `MOV R0, 129
MOV R1, R0
ROL R0, 2
STC ; CF를 1로 설정
RCL R1, 2
HLT`,
    hint: "RCL은 한 칸 돌 때마다 이전 CF를 오른쪽 끝에 넣습니다. 두 번째 칸에서 쓸 CF를 먼저 찾아보세요.",
    goal: "R1", answer: 7, why: "CF가 1이라 첫 회전에서 3이 됩니다. 빠져나온 1을 다시 넣어 7이 됩니다. ROL 결과는 6입니다.",
  },
  {
    id: "reverse", concept: "시프트와 회전", name: "RCR 뒤에 RCL 실행하기",
    bridge: "STC로 CF를 먼저 1로 만들어 RCR이 왼쪽에 채울 비트를 정합니다. 107은 16진수로 6Bh이고, AL에 해당하는 레지스터는 R0입니다.",
    compare: {
      title: "x86으로 쓰면",
      code: `stc
mov al, 107
rcr al, 1
rcl al, 3`,
    },
    code: `STC
MOV R0, 107 ; 6Bh
RCR R0, 1
RCL R0, 3
HLT`,
    hint: "RCR에서 오른쪽으로 나온 비트가 다음 RCL의 첫 입력입니다. CF와 R0을 붙여서 생각해 보세요.",
    goal: "R0", answer: 174, why: "RCR 뒤에는 181(B5h), CF는 1입니다. RCL 세 번의 저장값은 107, 215, 174(AEh)입니다.",
  },
  {
    id: "double", concept: "시프트와 회전", name: "SHLD로 두 바이트 잇기",
    bridge: "x86의 SHLD는 16비트 이상의 값에만 쓸 수 있습니다. 여기에서는 8비트로 줄였습니다. 아래처럼 두 바이트를 AX에 이어 놓고 밀면 AH에 같은 결과가 남습니다.",
    compare: {
      title: "x86으로 쓰면",
      code: `mov ah, 166 ; R0
mov al, 172 ; R1
shl ax, 4 ; AH는 106`,
    },
    code: `MOV R0, 166 ; A6h
MOV R1, 172 ; ACh
SHLD R0, R1, 4
HLT`,
    hint: "R0을 왼쪽으로 네 칸 밀고 R1의 상위 네 비트를 복사합니다. 이 예제는 8비트로 축소한 연습입니다.",
    goal: "R0", answer: 106, why: "10100110의 하위 0110 뒤에 10101100의 상위 1010이 붙어 01101010이 됩니다. R1은 그대로입니다.",
  },
  {
    id: "shrd", concept: "시프트와 회전", name: "SHRD로 상위 비트 채우기",
    bridge: "x86의 SHRD도 16비트 이상의 값에만 쓸 수 있습니다. 아래처럼 R1을 위쪽, R0을 아래쪽에 이어 놓고 오른쪽으로 밀면 AL에 같은 결과가 남습니다.",
    compare: {
      title: "x86으로 쓰면",
      code: `mov ah, 84 ; R1
mov al, 75 ; R0
shr ax, 4 ; AL은 68`,
    },
    code: `MOV R0, 75
MOV R1, 84
SHRD R0, R1, 4
HLT`,
    hint: "R0을 오른쪽으로 네 칸 옮긴 뒤 비어 있는 왼쪽 네 칸에 R1의 하위 네 비트가 들어갑니다.",
    goal: "R0", answer: 68, why: "01001011에서 남은 0100 앞에 R1의 하위 0100이 붙어 01000100, 즉 68입니다.",
  },
  {
    id: "times26", concept: "시프트와 회전", name: "시프트와 덧셈으로 26배 만들기",
    bridge: "x86에서도 곱할 수를 2의 거듭제곱의 합으로 나누면 시프트와 덧셈만으로 곱할 수 있습니다. 여기에서는 중간 곱을 스택에 잠시 보관합니다.",
    code: `MOV R0, 2
MOV R1, R0
SHL R1, 4
PUSH R1
MOV R1, R0
SHL R1, 3
SHL R0, 1
ADD R0, R1
POP R1
ADD R0, R1
HLT`,
    hint: "26을 16 + 8 + 2로 나눕니다. R1을 다시 쓰기 전에 스택에 무엇을 보관했는지 확인하세요.",
    goal: "R0", answer: 52, why: "2의 2배와 8배를 더한 뒤 스택에서 되찾은 16배를 더하면 4 + 16 + 32입니다.",
  },
  {
    id: "imul", concept: "곱셈과 나눗셈", name: "MUL과 IMUL의 CF 비교",
    bridge: "x86에서 피연산자가 하나인 8비트 곱셈은 AL과 곱해 AX에 저장합니다. 여기에서는 AL이 R0, AH가 R1입니다. MUL은 상위 바이트가 0인지 확인합니다. IMUL은 하위 바이트를 부호 확장해 전체 곱을 복원할 수 있는지 확인합니다.",
    code: `MOV R0, 255 ; 부호를 읽으면 -1
MOV R2, 2
MUL R2
MOV R0, 255
IMUL R2
HLT`,
    hint: "IMUL의 전체 곱이 부호 있는 8비트 범위 안에 들어가는지 보세요. R1이 0인지로 판단하면 될까요?",
    goal: "CF", answer: 0, why: "MUL은 255 × 2라 CF가 1입니다. IMUL의 −1 × 2는 −2라 R1이 255여도 CF는 0입니다.",
  },
  {
    id: "divide", concept: "곱셈과 나눗셈", name: "R1:R0을 묶어 나누기",
    bridge: "x86의 16비트 나눗셈이 DX:AX를 나누는 것과 같은 원리입니다. 여기서 콜론은 두 레지스터를 이어 하나의 수로 읽는다는 뜻입니다.",
    code: `MOV R1, 1 ; 상위 바이트
MOV R0, 3 ; 하위 바이트
MOV R2, 2
DIV R2
HLT`,
    hint: "나눌 수는 R1 × 256 + R0입니다. 몫은 R0, 나머지는 R1로 갑니다.",
    goal: "R0", answer: 129, why: "259를 2로 나누면 몫은 129, 나머지는 1입니다.",
  },
  {
    id: "cbw", concept: "곱셈과 나눗셈", name: "CBW로 부호를 확장한 뒤 나누기",
    bridge: "AL은 R0, AH는 R1, CL은 R2에 해당합니다. R0에 −48의 8비트 표현인 208을 넣고 CBW로 R1까지 부호를 확장합니다.",
    compare: {
      title: "x86으로 쓰면",
      code: `mov al, -48
cbw
mov cl, 5
idiv cl ; 몫 AL, 나머지 AH`,
    },
    code: `MOV R0, 208 ; -48
CBW
MOV R2, 5
IDIV R2
HLT`,
    hint: "몫의 소수 부분을 버린 다음 나머지를 구하세요. 음수의 8비트 저장값은 256을 더해 얻을 수 있습니다.",
    goal: "R1", answer: 253, why: "−48 = (−9) × 5 + (−3)입니다. 나머지 −3은 R1에 253으로 저장됩니다.",
  },
  {
    id: "idiv", concept: "곱셈과 나눗셈", name: "IMUL의 전체 곱을 IDIV로 읽기",
    bridge: "한 피연산자 IMUL의 전체 곱이 이미 R1:R0에 있습니다. 별도로 부호를 확장하면 상위 바이트를 덮어쓰므로 IDIV가 곧바로 곱을 읽습니다.",
    code: `MOV R0, 249 ; 부호를 읽으면 -7
MOV R2, 3
IMUL R2
MOV R2, 4
IDIV R2
HLT`,
    hint: "IDIV는 R1:R0 전체를 부호 있게 읽고 몫의 소수 부분을 버립니다. 나머지의 저장값을 적어 보세요.",
    goal: "R1", answer: 255, why: "−21 ÷ 4의 몫은 −5이고 나머지는 −1입니다. −1의 8비트 저장값은 255입니다.",
  },
  {
    id: "adc", concept: "자리올림과 빌림", name: "ADC로 자리올림 이어받기",
    bridge: "x86에서 32비트 레지스터 두 개로 64비트 수를 더할 때도 같은 방법을 씁니다. 여기에서는 상위와 하위 바이트를 R1:R0으로 읽습니다.",
    compare: {
      title: "x86으로 쓰면",
      code: `mov ah, 0
mov al, 255
add al, 255
adc ah, 0 ; AX는 510`,
    },
    code: `MOV R1, 0 ; 상위 바이트
MOV R0, 255
ADD R0, 255
ADC R1, 0
HLT`,
    hint: "하위 바이트에서 생긴 CF가 ADC에 한 번 더해집니다. ADC 실행 전과 후의 CF를 구분해 보세요.",
    goal: "R1", answer: 1, why: "255 + 255 = 510이므로 R0은 254, CF는 1입니다. ADC는 0 + 0 + 1을 R1에 저장합니다.",
  },
  {
    id: "sbb", concept: "자리올림과 빌림", name: "SBB로 빌림 이어받기",
    bridge: "R1:R0을 이어 하나의 수 256으로 읽고 1을 뺍니다. x86에서 여러 레지스터에 걸친 큰 수를 뺄 때도 같은 방법을 씁니다.",
    compare: {
      title: "x86으로 쓰면",
      code: `mov ah, 1
mov al, 0
sub al, 1
sbb ah, 0 ; AX는 255`,
    },
    code: `MOV R1, 1
MOV R0, 0
SUB R0, 1
SBB R1, 0
HLT`,
    hint: "하위 바이트 0에서 1을 빼려면 윗자리에서 빌려야 합니다. SBB는 이전 CF도 함께 뺍니다.",
    goal: "R1", answer: 0, why: "SUB로 R0은 255, CF는 1이 됩니다. 위쪽에서 1 − 0 − 1을 계산해 R1은 0이 됩니다.",
  },
  {
    id: "array", concept: "배열과 문자", name: "주소를 옮겨 배열 합 구하기",
    bridge: "x86에서 WORD 배열을 읽을 때는 주소를 2씩 늘립니다. 여기에서는 BYTE 배열이라 1씩 늘립니다.",
    code: `MOV [32], 4
MOV [33], 7
MOV [34], 2
MOV R1, 32
MOV R2, 3
next: ADD R0, [R1]
ADD R1, 1
SUB R2, 1
JNZ next
HLT`,
    hint: "한 원소는 한 바이트입니다. R1은 주소이고 [R1]은 그 주소에 든 값입니다.",
    goal: "R0", answer: 13, why: "주소 32, 33, 34를 차례로 읽어 4 + 7 + 2를 누적합니다.",
  },
  {
    id: "display", concept: "배열과 문자", name: "비트를 문자로 메모리에 쓰기",
    bridge: "x86의 32비트 EAX라면 같은 일을 32번 반복합니다. 여기에서는 8비트라 8칸만 씁니다. 주소 32~39의 값 48과 49는 ASCII 문자 0과 1입니다.",
    code: `MOV R0, 166
MOV R1, 32
MOV R2, 8
L1: SHL R0, 1
MOV [R1], 48
JNC L2
MOV [R1], 49
L2: ADD R1, 1
SUB R2, 1
JNZ L1
MOV R3, [34]
HLT`,
    hint: "왼쪽으로 빠져나온 비트가 순서대로 저장됩니다. 주소 34는 왼쪽에서 몇 번째 비트에 대응할까요?",
    goal: "R3", answer: 49, why: "166은 10100110입니다. 세 번째 비트가 1이므로 주소 34에는 문자 1의 값 49가 들어갑니다.",
  },
  {
    id: "ascii", concept: "배열과 문자", name: "숫자 배열을 ASCII로 복사하기",
    bridge: "x86의 LODSB와 STOSB는 한 바이트를 옮기면서 주소도 함께 바꿉니다. 여기에서는 MOV와 ADD로 풀어 썼습니다. 입력은 주소 16~18, 출력은 32~34입니다.",
    code: `MOV [16], 1
MOV [17], 2
MOV [18], 3
MOV R1, 16
MOV R2, 32
MOV R3, 3
L1: MOV R0, [R1]
OR R0, 48
MOV [R2], R0
ADD R1, 1
ADD R2, 1
SUB R3, 1
JNZ L1
HLT`,
    hint: "마지막 원소와 48(00110000)을 비트 OR로 결합합니다. 숫자 3과 문자 3의 차이입니다.",
    goal: "R0", answer: 51, why: "3의 하위 비트가 그대로 남아 00110011이 됩니다. 주소 32~34에는 49, 50, 51이 저장됩니다.",
  },
  {
    id: "copy", concept: "배열과 문자", name: "REP MOVSB로 문자열 복사하기",
    bridge: "x86은 ESI, EDI, ECX를 씁니다. 여기에서는 R1이 읽을 곳, R2가 쓸 곳, R3이 횟수입니다. x86은 방향 플래그(DF)로 주소를 줄여 갈 수도 있지만 이 CPU는 늘리기만 합니다.",
    compare: {
      title: "x86으로 쓰면",
      code: `mov esi, OFFSET source
mov edi, OFFSET target
mov ecx, LENGTHOF source
cld
rep movsb`,
    },
    code: `source BYTE "CPU!"
target BYTE 4 DUP(?)

MOV R1, OFFSET source
MOV R2, OFFSET target
MOV R3, LENGTHOF source
REP MOVSB ; R3번 복사
MOV R0, target+2
HLT`,
    hint: "target+2에는 source의 세 번째 글자가 복사됩니다. 대문자 A의 ASCII 코드는 65입니다.",
    goal: "R0", answer: 85, why: "세 번째 글자는 U입니다. A가 65이므로 스무 글자 뒤의 U는 85입니다.",
  },
  {
    id: "find", concept: "배열과 문자", name: "REPNE SCASB로 글자 찾기",
    bridge: "x86의 SCASB는 AL을 EDI가 가리키는 칸과 비교합니다. 여기에서는 R0과 R2가 그 역할을 합니다. REPNE는 두 값이 다른 동안 되풀이합니다.",
    code: `text BYTE "HELLO"

MOV R0, 'L'
MOV R2, OFFSET text
MOV R3, LENGTHOF text
REPNE SCASB ; 다른 동안 반복
JNE none ; 끝까지 없었음
DEC R2 ; 지나친 한 칸을 되돌림
none: HLT`,
    hint: "SCASB는 비교한 다음 R2를 늘립니다. 찾은 순간 R2는 어디를 가리킬까요?",
    goal: "R2", answer: 2, why: "세 번째 글자에서 같아져 멈춥니다. 그때 R2는 이미 3이므로 DEC로 2번 칸으로 되돌립니다.",
  },
  {
    id: "matrix", concept: "배열과 문자", name: "2차원 배열의 행과 열 찾기",
    bridge: "3행 5열 BYTE 표를 주소 150부터 저장합니다. x86에서 [EBX+ESI]로 읽듯이 [R1+R2]로 읽습니다. 원소 크기가 1바이트라 열 인덱스를 그대로 더합니다.",
    compare: {
      title: "C로 쓰면",
      code: `unsigned char table[3][5];
R0 = table[1][2];`,
    },
    code: `MOV [150], 16 ; 0행
MOV [151], 32
MOV [152], 48
MOV [153], 64
MOV [154], 80
MOV [155], 96 ; 1행
MOV [156], 112
MOV [157], 128
MOV [158], 144
MOV [159], 160
MOV [160], 176 ; 2행
MOV [161], 192
MOV [162], 208
MOV [163], 224
MOV [164], 240
MOV R1, 150 ; 시작 주소
ADD R1, 5   ; 1행 × 5바이트
MOV R2, 2   ; 열 인덱스
MOV R0, [R1+R2]
HLT`,
    hint: "3행 5열 배열에서 인덱스는 0부터 셉니다. 시작 주소 + 행 번호 × 한 행의 바이트 수 + 열 번호를 계산해 보세요.",
    goal: "R0", answer: 128, why: "한 원소가 1바이트라 [1][2]의 주소는 150 + 1 × 5 + 2 = 157입니다. 그 칸에는 128(80h)이 있습니다.",
  },
  {
    id: "recursion", concept: "재귀", name: "재귀 호출로 합 구하기",
    bridge: "반복으로 같은 합을 구한 실습과 달리 호출할 때마다 스택에 복귀 주소가 쌓입니다. x86에서는 합계를 EAX, 남은 수를 ECX에 두고 같은 모양으로 쓸 수 있습니다.",
    code: `MOV R0, 0
MOV R1, 5
CALL CalcSum
HLT
CalcSum: CMP R1, 0
JZ done
ADD R0, R1
SUB R1, 1
CALL CalcSum
done: RET`,
    hint: "R1이 0일 때는 더하지 않고 복귀합니다. 그 뒤에는 쌓인 복귀 주소를 차례대로 꺼냅니다.",
    goal: "R0", answer: 15, why: "R0에 5부터 1까지 누적합니다. 0에서 멈추고 총 여섯 번의 RET로 복귀합니다.",
  },
  {
    id: "factorial", concept: "재귀", name: "재귀 호출에서 돌아오며 곱하기",
    bridge: "8비트에 담을 수 있는 가장 큰 팩토리얼인 5!을 구합니다. 스택에는 1바이트 인수와 복귀 주소만 저장합니다. MUL이 R1도 바꾸므로 인수는 R2로 읽습니다.",
    code: `PUSH 5
CALL fact
HLT
fact: MOV R2, [SP+1]
CMP R2, 0
JNZ more
MOV R0, 1
RET 1
more: SUB R2, 1
PUSH R2
CALL fact
MOV R2, [SP+1]
MUL R2
RET 1`,
    hint: "0!은 1입니다. 재귀 호출에서 돌아온 뒤에야 각 호출의 인수를 다시 읽고 곱합니다.",
    goal: "R0", answer: 120, why: "1에서 시작해 1, 2, 3, 4, 5를 차례로 곱합니다. RET 1마다 인수 한 칸씩 정리합니다.",
  },
];

export const CONCEPTS = [...new Set(EXAMPLES.map((example) => example.concept))];

export function findExample(code: string): Example | undefined {
  return EXAMPLES.find((example) => example.code === code);
}

export function goalValue(cpu: CpuState, goal: Goal) {
  if (goal === "SP") return cpu.sp;
  const flag = FLAGS.find(({ name }) => name === goal);
  if (flag) return Number(cpu[flag.key]);
  return cpu.registers[goal as RegisterName];
}
