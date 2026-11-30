# RxChain — Blockchain-Based Prescription Verification

**An educational Blockchain Technology project demonstrating smart contracts, role-based authorization, and prescription verification through a web interface.**

RxChain is a practical demonstration of how **Solidity, Ethereum-compatible wallets, and a React application** can work together to manage a simple prescription workflow. It brings together four participants — **Admin, Doctor, Pharmacy, and Patient** — to illustrate blockchain interactions, integrity checks, and the lifecycle of a digital prescription.

The project is intended for **learning and demonstration**, using synthetic prescriptions and disposable development-wallet accounts.

## Project objectives

- Understand smart contract development and deployment with **Solidity and Hardhat**.
- Demonstrate different **role-authorized operations** for an administrator, doctors, and pharmacies.
- Illustrate **hash-based comparison**, prescription status changes, and expiry validation.
- Connect a **React frontend** to a deployed contract using **ethers.js and MetaMask**.
- Demonstrate prescription lookup with a **QR code containing a prescription ID**.

## Main features

| Role | Demonstrated functionality |
|---|---|
| **Admin** | Register doctor and pharmacy wallet addresses, and activate or deactivate them. |
| **Doctor** | Create prescriptions for a patient wallet (patient details, diagnosis, medicine and dosage), generate and download a QR code, and view issued prescriptions with search and status filters. |
| **Pharmacy** | Look up a prescription by ID or by scanning/uploading its QR code, check its status and expiry, and fulfill it after the re-entered details match the stored hash. |
| **Patient** | Register the connected wallet and view prescriptions issued to it, with search and status filters. |

The application supports **Active, Fulfilled, and Cancelled** prescription states, an **Expired** display for prescriptions past their validity period, contract events, and QR-based prescription lookup. The smart contract also lets the issuing doctor cancel an active prescription.

**Role-based login:** the first screen asks which role you are logging in as. After you connect MetaMask, the application checks the connected wallet against the contract (the admin address, or the registered doctor/pharmacy records) and only shows that role's tools. A wallet that is not registered for the chosen role is turned away. If MetaMask is on a different network, the application first asks it to add or switch to the **Hardhat Local** network (chain ID 31337).

## Technology stack

| Technology | Purpose |
|---|---|
| **Solidity** | Smart contract and role-specific rules |
| **Hardhat** | Local blockchain, compilation, tests and contract deployment |
| **React + Vite** | Application interface |
| **ethers.js v6** | Interacting with the deployed smart contract |
| **MetaMask** | Connecting and selecting a blockchain wallet |
| **qrcode.react / html5-qrcode** | Displaying and scanning QR codes |

## How the project works

1. Deploy the `PrescriptionVerification` smart contract to a local Ethereum-compatible development network.
2. Connect MetaMask with a disposable local test wallet.
3. The administrator registers sample doctors and pharmacies.
4. A registered doctor creates a synthetic prescription for a patient wallet. The patient's name, date of birth, diagnosis and dosage, together with the medicine summary, are combined and hashed (keccak256) in the browser. Only the **hash** and the medicine summary are sent to the contract; the other details are not stored on-chain.
5. A QR code representing the **prescription ID only** is generated for easier lookup.
6. A registered pharmacy looks up the prescription, re-enters the patient details, and fulfills it only if the prescription is active, within its validity period, and the recomputed hash matches the stored one.
7. The patient can view prescriptions linked to their connected wallet.

**Note:** The contract's hash comparison checks whether supplied details match the recorded hash. Demo information is used throughout; do not enter real patient records or real-wallet credentials.

## Screenshots

### Role selection
![Role selection](screenshots/role_selection.png)

### Admin Dashboard

![Admin dashboard](screenshots/admin_dashboard.png)

| Doctor Registration | Pharmacy Registration |
|---|---|
| ![Doctor registration](screenshots/doctor_registration.png) | ![Pharmacy registration](screenshots/pharmacy_registration.png) |

### Doctor Dashboard

![Doctor dashboard](screenshots/doctor_dashboard.png)

| Prescription created | QR code generated |
|---|---|
| ![Prescription created](screenshots/prescription_created.png) | ![QR code generated](screenshots/qrcode_generated.png) |

| Issued prescriptions | Issued prescriptions-2 |
|---|---|
| ![Issued prescription](screenshots/issued_prescription.png) | ![Issued prescription 2](screenshots/issued_prescription2.png) |

**Prescription list (all statuses)**

![All prescriptions](screenshots/all_prescriptions.png)

### Pharmacy Dashboard

![Pharmacy dashboard](screenshots/pharmacy_dashboard.png)

| Prescription lookup | Prescription lookup-2 |
|---|---|
| ![Prescription lookup](screenshots/prescription_lookup.png) | ![Prescription lookup 2](screenshots/prescription_lookup2.png) |

| Prescription Verification | Fulfilled Verification |
|---|---|
| ![Prescription verification](screenshots/prescription_verification.png) | ![Fulfilled verification](screenshots/fulfilled_verification.png) |

**Tampered Verification (hash mismatch)**

![Tampered verification](screenshots/tampered_verification.png)

### Patient Dashboard

![Patient dashboard](screenshots/patient_dashboard.png)

| Prescription history | Patient prescription |
|---|---|
| ![Patient prescription history](screenshots/patient_presc_history.png) | ![Patient prescription](screenshots/patient_prescription.png) |

**A second patient wallet's prescriptions**

![Second patient prescriptions](screenshots/patient2_prescription.png)

| Deactivate doctor | Activate doctor |
|---|---|
| ![Deactivate doctor](screenshots/deactivate_doctor.png) | ![Activate doctor](screenshots/activate_doctor.png) |

| Deactivate pharmacy | Activate pharmacy |
|---|---|
| ![Deactivate pharmacy](screenshots/deactivate_pharmacy.png) | ![Activate pharmacy](screenshots/activate_pharmacy.png) |

## Project structure

```text
contracts/prescription-verification.sol     Solidity smart contract
scripts/deploy.js                          Contract deployment script
test/prescription-verification.test.js      Hardhat contract tests
hardhat.config.js                          Blockchain development configuration
screenshots/                               Screenshots used in this README
frontend/src/App.jsx                       React user interface
frontend/src/App.css                       Interface styling
frontend/src/PrescriptionVerification.json  Contract ABI for frontend interaction
frontend/src/contract-address.js           Development contract address
```

## Run the project locally

**Requirements:** Node.js, npm and MetaMask (or another compatible browser wallet). Use a **local test blockchain** and disposable accounts, rather than a real-funds wallet.

In the project root, install packages and run the included tests:

```powershell
npm ci
npx hardhat test
```

Start the local blockchain in **Terminal 1** and leave it running:

```powershell
npx hardhat node
```

Compile and deploy the smart contract in **Terminal 2**:

```powershell
npx hardhat compile
npx hardhat run scripts/deploy.js --network localhost
```

Copy the contract ABI into the frontend, and set the deployed address in `frontend/src/contract-address.js` if it differs from the existing value:

```powershell
cd frontend
copy artifacts\contracts\prescription-verification.sol\PrescriptionVerification.json frontend\src\PrescriptionVerification.json
```

Configure MetaMask to use the local network and a disposable test account:

| Setting | Value |
|---|---|
| Network name | Hardhat Local |
| RPC URL | `http://127.0.0.1:8545` |
| Chain ID | `31337` |
| Currency symbol | ETH |

When you choose a role, the application asks MetaMask to add or switch to this network. Approve the prompt; MetaMask may show a warning about the network name or symbol, which is expected for a local network.

Import the disposable accounts that `npx hardhat node` prints, and use one for each role. The account Hardhat lists first (Account #0) deploys the contract and is therefore the admin.

Start the web interface in **Terminal 3**:

```powershell
cd frontend
npm ci
npm run dev
```

Open the local URL printed by Vite, choose a role, and connect your test wallet.

**Each time you restart `npx hardhat node`, the blockchain starts empty.** Redeploy the contract, re-copy the ABI, and register the doctor and pharmacy again. MetaMask may also need its activity and nonce data cleared (Settings → Developer tools) after a restart.

## Limitations

- A single admin account controls registration, which is a central point of trust in this design.
- The system checks that submitted details match what was recorded; it does not judge whether a prescription is clinically appropriate.
- Scanning a QR code shown on another screen with a laptop webcam can be unreliable, so uploading the QR image is the dependable option.
- Tested on a local development network only.

## Authors

- Siddhi Sasidharan
- Athulya Pradeepkumar

## Educational purpose

RxChain was developed to make core blockchain concepts easier to understand through a familiar prescription scenario. It demonstrates **contract deployment, wallet interaction, role-controlled state changes, hash-based verification, and blockchain-backed record lookup** in one simple application.
