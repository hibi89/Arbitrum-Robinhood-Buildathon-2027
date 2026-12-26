# Arbitrum · 같은 총액, 달라진 지급 대상

> 2026-12-26 · 자체 ML 분석 엔진과 IL LABS Quality Engine(QE)은 설계·구현·검수·발표 범위에서 제외한다. 일반 회귀 시험과 대회 필수 기술은 유지한다.

## 확정 구성 · 2026-12-25

총액을 유지한 채 지급 대상을 변경한다. 변경 전 승인을 거부하고 새 배분에 재승인한 뒤 한 번만 실행한다.

**검증 설계** — 제품별 테스트에서 승인 순서, 응답 유실과 동시 재시도를 비교한다. ORBIT은 이력만 읽는다. 승인 유효성은 배분과 버전 일치로 결정한다.

**다음 검증** — 대회 기간에 작업한 변경분을 분리하고 지정 테스트넷에서 구버전 거부, 재승인, 중복 차단 영수증을 확인한다. 로컬 재생과 구별한다.

[Design](docs/BLUEPRINT.md) · [Portfolio](https://github.com/hibi89/hackathon-command-center-2026/blob/main/projects/SOVIA.md) · [Engine scope](https://github.com/hibi89/IL-LABS-SOVIA/blob/main/docs/ENGINE-SCOPE.md)

Can a revised allocation invalidate an old approval even when the total is unchanged?

**[현재 설계도 · Working design](docs/BLUEPRINT.md)** · [공통 시험 예제](docs/case-100.json)

2026-12-24 · [배분 변경과 재승인 추적 · 검증 계획](REQUIREMENTS.md#orbit-scope)

설계 단계. 첫 시연 후보와 전환 기준을 문서화했습니다. 구성은 확정했고 출품 전 검증은 남아 있습니다.

---

## 기존 연구 저장소 · Arbitrum-Robinhood-Buildathon-2027
Arbitrum Robinhood Buildathon 2027 — public Haechong development workspace

## SOVIA 연동 설계 · 2026-12-24

**Arbitrum의 역할** — 지급 배분표의 버전과 승인 대상을 대조한다. 독립 시연에서는 v1 승인으로 v2 실행을 시도하면 보류하고, 새로 승인한 v2를 두 번 요청해도 모의 처리 기록이 한 건만 남아야 한다.

**공통 기반**은 Cognizant의 출처 대조와 Arbitrum의 승인 버전 확인이다. Twilio는 현장 확인이 필요할 때만 연결한다. 전화 연결이 없어도 자료로 확인된 건은 진행하고, 확인이 필요한 건은 보류한다.

### 구매 100개로 보는 연결 순서

| 단계 | 프로젝트 | 판단과 다음 단계 |
|---|---|---|
| 1 | [Cognizant](https://github.com/hibi89/Cognizant-Open-Agentic-Web-2027) | A 60개와 B 40개에서 24개가 겹친다. 확인된 수량은 76개다. |
| 2 | [Twilio](https://github.com/hibi89/Twilio-Voice-AI-Hackathon-2027) | 담당자가 같은 상자라고 정정한다. 부족한 24개는 C에서 조달하는 안을 만든다. |
| 3 | [Nebius · RuleLens](https://github.com/hibi89/Nebius-AI-Builder-2027) | 새 공급처 C에 적용할 조항을 찾아 필요한 검토와 근거를 제시한다. |
| 4 | [Arbitrum](https://github.com/hibi89/Arbitrum-Robinhood-Buildathon-2027) | 총액은 100만 원이지만 A·B 각 60만·40만 원에서 A·B·C 각 60만·16만·24만 원으로 바뀐다. 이전 승인을 차단하고 다시 승인을 받는다. |
| 5 | [MACHINE AGE · SOVIA](https://github.com/hibi89/Machine-Age-2027) | 검토 과정을 조율하고 승인된 최신 계획만 한 번 처리한다. |

같은 주문 번호 아래 근거, 배분표, 규정 버전을 함께 추적한다. 승인 후 어느 하나라도 바뀌면 실행을 멈추고 다시 검토한다. [합성 구매 예제](https://github.com/hibi89/Cognizant-Open-Agentic-Web-2027/blob/main/docs/case-100.json)는 시연용이며 실제 지급은 없다.

각 출품작은 다른 네 서비스 없이 자체 예제로 시연한다. 공통 예제와 기존 설계, 대회 기간에 새로 개발한 기능은 별도로 기록한다. 이 연동 계획은 구현 및 통합 검증 전이다.
