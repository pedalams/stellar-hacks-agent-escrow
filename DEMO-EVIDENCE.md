# Demo evidence — Stellar testnet

Generated 2026-12-26T04:34:24.272Z by `npm run demo`. All accounts are
throwaway testnet accounts funded by Friendbot; no real funds involved.

- Client: [GCWMOF7PS65RVX43JOBVHQJ4GYV47PWSELWJJQWEISRJLPXOUW7PLCN3](https://stellar.expert/explorer/testnet/account/GCWMOF7PS65RVX43JOBVHQJ4GYV47PWSELWJJQWEISRJLPXOUW7PLCN3)
- Agent: [GDWX2W5NNOYODIRHAEVNXGWXNMWRQZLT5EPROBPV5L5ZLHAFU4WX55HS](https://stellar.expert/explorer/testnet/account/GDWX2W5NNOYODIRHAEVNXGWXNMWRQZLT5EPROBPV5L5ZLHAFU4WX55HS)

## Job A — happy path (lock → proof → release), 25 XLM

- Escrow account: [GDRKRKQZLD7ZRKUWZU5QP45AQL3JQE7VAR6DMO55KIS5KFYUHEBQ37MG](https://stellar.expert/explorer/testnet/account/GDRKRKQZLD7ZRKUWZU5QP45AQL3JQE7VAR6DMO55KIS5KFYUHEBQ37MG)
- Lock tx: [28d838b24b1871b795371668670bb506bb7cf250e8dbb40ac4c5d6e1d7a4f94d](https://stellar.expert/explorer/testnet/tx/28d838b24b1871b795371668670bb506bb7cf250e8dbb40ac4c5d6e1d7a4f94d)
- Proof sha256: `e9e885574eb83d1e47c06fbbe195e88ea9d6c42f8a0991202d8f7d79d5890f08`
- Proof submission tx: [7e599ca572dd79662e0a5255365b48ee5c3d118f23d018f530ef0639b9df5b3c](https://stellar.expert/explorer/testnet/tx/7e599ca572dd79662e0a5255365b48ee5c3d118f23d018f530ef0639b9df5b3c)
- Release tx: [4ae0553a404628b7eb318b00d06ee808ef27ed4e8ccd204313726d6df595bc16](https://stellar.expert/explorer/testnet/tx/4ae0553a404628b7eb318b00d06ee808ef27ed4e8ccd204313726d6df595bc16)
- Final state: RELEASED

## Job B — timeout path (lock → deadline → pre-signed refund), 10 XLM

- Escrow account: [GDJ5YQQNZ6KSGLBOG4KGLUYBTAWPXNOT7MEB5UEWX3HNYHKKU2XNHX5P](https://stellar.expert/explorer/testnet/account/GDJ5YQQNZ6KSGLBOG4KGLUYBTAWPXNOT7MEB5UEWX3HNYHKKU2XNHX5P)
- Lock tx: [c43fbdc1416bf3f16401d8fcc6005242af0178b848c93f3211521e3d8ad8d786](https://stellar.expert/explorer/testnet/tx/c43fbdc1416bf3f16401d8fcc6005242af0178b848c93f3211521e3d8ad8d786)
- Refund tx: [9a7c4e7b44c4bfa024b363f2b5557401e32e3529ed30b6da6c1302ca15da4d14](https://stellar.expert/explorer/testnet/tx/9a7c4e7b44c4bfa024b363f2b5557401e32e3529ed30b6da6c1302ca15da4d14)
- Final state: REFUNDED

## Balances after demo (testnet XLM)

- Client: 9968.9999400
- Agent: 10024.9999900
