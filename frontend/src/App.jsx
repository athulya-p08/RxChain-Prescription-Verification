import { useState, useEffect } from "react";
import { QRCodeSVG } from "qrcode.react";
import { ethers } from "ethers";
import contractArtifact from "./PrescriptionVerification.json";
import { CONTRACT_ADDRESS } from "./contract-address";
import "./App.css";
import { Html5QrcodeScanner, Html5Qrcode } from "html5-qrcode";

const ROLE_INFO = {
  admin: {
    label: "Admin",
    desc: "Register and manage doctors and pharmacies."
  },
  doctor: {
    label: "Doctor",
    desc: "Issue and manage prescriptions."
  },
  pharmacy: {
    label: "Pharmacy",
    desc: "Verify and dispense prescriptions."
  },
  patient: {
    label: "Patient",
    desc: "View your own prescription history."
  }
};

const STATUS_LABELS = [
  "Active",
  "Fulfilled",
  "Cancelled"
];

function App() {
  const [account, setAccount] = useState(null);
  const [contract, setContract] = useState(null);
  const [adminAddress, setAdminAddress] = useState("");
  const [error, setError] = useState("");

  const [selectedRole, setSelectedRole] = useState(null);
  const [roleCheckStatus, setRoleCheckStatus] = useState(null);

  // =========================================================
  // ADMIN
  // =========================================================

  const [addr, setAddr] = useState("");
  const [regRole, setRegRole] = useState("doctor");
  const [name, setName] = useState("");
  const [license, setLicense] = useState("");
  const [status, setStatus] = useState("");

  const [doctors, setDoctors] = useState([]);
  const [pharmacies, setPharmacies] = useState([]);
  const [adminListStatus, setAdminListStatus] = useState("");

  // =========================================================
  // DOCTOR
  // =========================================================

  const [patientAddr, setPatientAddr] = useState("");
  const [patientName, setPatientName] = useState("");
  const [patientDOB, setPatientDOB] = useState("");
  const [disease, setDisease] = useState("");
  const [medicineSummary, setMedicineSummary] = useState("");
  const [dosage, setDosage] = useState("");
  const [validityDays, setValidityDays] = useState(30);

  const [rxStatus, setRxStatus] = useState("");
  const [lastCreatedId, setLastCreatedId] = useState(null);

  const [doctorPrescriptions, setDoctorPrescriptions] = useState([]);
  const [doctorHistoryStatus, setDoctorHistoryStatus] = useState("");
  const [doctorSearch, setDoctorSearch] = useState("");
  const [doctorFilter, setDoctorFilter] = useState("all");

  // =========================================================
  // PHARMACY
  // =========================================================

  const [scanning, setScanning] = useState(false);
  const [lookupId, setLookupId] = useState("");

  const [rxData, setRxData] = useState(null);
  const [validity, setValidity] = useState(null);
  const [lookupStatus, setLookupStatus] = useState("");

  const [verifyName, setVerifyName] = useState("");
  const [verifyDOB, setVerifyDOB] = useState("");
  const [verifyDisease, setVerifyDisease] = useState("");
  const [verifyDosage, setVerifyDosage] = useState("");

  const [fulfillStatus, setFulfillStatus] = useState("");

  // =========================================================
  // PATIENT
  // =========================================================

  const [myPrescriptions, setMyPrescriptions] = useState([]);
  const [historyStatus, setHistoryStatus] = useState("");
  const [historySearch, setHistorySearch] = useState("");
  const [historyFilter, setHistoryFilter] = useState("all");

  const [patientRegistered, setPatientRegistered] = useState(false);
  const [patientRegistrationStatus, setPatientRegistrationStatus] =
    useState("");

  // =========================================================
  // QR SCANNER
  // =========================================================

  useEffect(() => {
    if (!scanning) return;

    const scanner = new Html5QrcodeScanner(
      "qr-reader",
      {
        fps: 10,
        qrbox: 250,
        aspectRatio: 1.0,
        videoConstraints: {
          width: { ideal: 1280 },
          height: { ideal: 720 }
        }
      },
      false
    );

    scanner.render(
      (decodedText) => {
        setLookupId(decodedText);
        setScanning(false);
        scanner.clear();
      },
      () => {}
    );

    return () => {
      scanner.clear().catch(() => {});
    };
  }, [scanning]);

  // =========================================================
  // HELPERS
  // =========================================================

  const shortAddr = (a) =>
    a ? `${a.slice(0, 6)}…${a.slice(-4)}` : "";

  const stampClass = (statusNum) => {
    if (statusNum === 0) return "stamp stamp-active";
    if (statusNum === 1) return "stamp stamp-fulfilled";
    return "stamp stamp-cancelled";
  };

  const formatDate = (timestamp) => {
    if (!timestamp) return "—";

    return new Date(
      Number(timestamp) * 1000
    ).toLocaleString();
  };

  const isExpired = (timestamp) => {
    if (!timestamp) return false;

    return Date.now() >
      Number(timestamp) * 1000;
  };

  const getDisplayStatus = (p) => {
    const statusNum = Number(p.status);

    if (
      statusNum === 0 &&
      isExpired(p.expiryDate)
    ) {
      return "Expired";
    }

    return STATUS_LABELS[statusNum];
  };

  const displayStampClass = (p) => {
    const statusNum = Number(p.status);

    if (
      statusNum === 0 &&
      isExpired(p.expiryDate)
    ) {
      return "stamp stamp-expired";
    }

    return stampClass(statusNum);
  };

  // =========================================================
  // LOGIN / ROLE CHECK
  // =========================================================

  const ensureHardhatNetwork = async () => {
    const chainId = await window.ethereum.request({ method: "eth_chainId" });
    if (chainId === "0x7a69") return;
    try {
      await window.ethereum.request({
        method: "wallet_switchEthereumChain",
        params: [{ chainId: "0x7a69" }]
      });
    } catch (switchError) {
      if (switchError.code === 4902) {
        await window.ethereum.request({
          method: "wallet_addEthereumChain",
          params: [{
            chainId: "0x7a69",
            chainName: "Hardhat Local",
            rpcUrls: ["http://127.0.0.1:8545"],
            nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 }
          }]
        });
      } else {
        throw new Error("Please switch MetaMask to the Hardhat Local network (Chain ID 31337).");
      }
    }
  };

  const loginAsRole = async (role) => {
    setError("");
    setSelectedRole(role);
    setRoleCheckStatus("checking");

    if (!window.ethereum) {
      setError("MetaMask not found. Please install it.");
      setRoleCheckStatus(null);
      return;
    }

    try {
      await ensureHardhatNetwork();

      const provider = new ethers.BrowserProvider(window.ethereum);
      await provider.send("eth_requestAccounts", []);
      const signer = await provider.getSigner();
      const address = await signer.getAddress();

      const code = await provider.getCode(CONTRACT_ADDRESS);
      if (code === "0x") {
        throw new Error(
          "No contract found at " + CONTRACT_ADDRESS +
          " on this network. Check that MetaMask is on Hardhat Local (31337), the Hardhat node is running, and the contract is deployed."
        );
      }

      const rxContract = new ethers.Contract(CONTRACT_ADDRESS, contractArtifact.abi, signer);
      const admin = await rxContract.admin();

      let ok = false;
      if (role === "admin") {
        ok = address.toLowerCase() === admin.toLowerCase();
      } else if (role === "doctor") {
        const d = await rxContract.doctors(address);
        ok = d.isRegistered && d.isActive;
      } else if (role === "pharmacy") {
        const p = await rxContract.pharmacies(address);
        ok = p.isRegistered && p.isActive;
      } else if (role === "patient") {
        ok = true;
      }

      setAccount(address);
      setContract(rxContract);
      setAdminAddress(admin);
      setRoleCheckStatus(ok ? "ok" : "mismatch");

      try {
        const registered = await rxContract.patients(address);
        setPatientRegistered(Boolean(registered));
      } catch {
        setPatientRegistered(false);
      }
    } catch (err) {
      setError(err.reason || err.message);
      setRoleCheckStatus(null);
    }
  };

  const retryLogin = () =>
    loginAsRole(selectedRole);

  const switchRole = () => {
    setSelectedRole(null);
    setAccount(null);
    setContract(null);
    setRoleCheckStatus(null);
    setError("");
  };

  // =========================================================
  // ADMIN - REGISTER
  // =========================================================

  const handleRegister = async (e) => {
    e.preventDefault();

    setStatus(
      "Submitting transaction..."
    );

    try {
      const cleanAddr =
        ethers.getAddress(
          addr.trim().toLowerCase()
        );

      const tx =
        regRole === "doctor"
          ? await contract.registerDoctor(
              cleanAddr,
              name,
              license
            )
          : await contract.registerPharmacy(
              cleanAddr,
              name,
              license
            );

      await tx.wait();

      setStatus(
        `${
          regRole === "doctor"
            ? "Doctor"
            : "Pharmacy"
        } registered successfully!`
      );

      setAddr("");
      setName("");
      setLicense("");

      loadAdminEntities();

    } catch (err) {
      setStatus(
        "Error: " +
        (err.reason ||
          err.message)
      );
    }
  };

  // =========================================================
  // ADMIN - LOAD ENTITIES
  // =========================================================

  const loadAdminEntities = async () => {
    if (!contract) return;

    setAdminListStatus(
      "Loading registered users..."
    );

    try {
      const doctorItems = [];
      const pharmacyItems = [];

      // Read all prescriptions only to find
      // addresses that have been interacted with
      // is not sufficient for complete enumeration.
      //
      // Therefore this frontend maintains a list
      // through addresses entered by admin.
      //
      // Existing registered addresses can also be
      // displayed from locally tracked state.

      setDoctors(doctorItems);
      setPharmacies(pharmacyItems);

      setAdminListStatus(
        "Enter a registered wallet address below to manage its status."
      );

    } catch (err) {
      setAdminListStatus(
        "Error: " +
        (err.reason ||
          err.message)
      );
    }
  };

  // =========================================================
  // ADMIN - CHANGE DOCTOR STATUS
  // =========================================================

  const handleDoctorStatus = async (
    doctorAddress,
    active
  ) => {
    setStatus(
      active
        ? "Activating doctor..."
        : "Deactivating doctor..."
    );

    try {
      const tx =
        await contract.setDoctorStatus(
          doctorAddress,
          active
        );

      await tx.wait();

      setStatus(
        active
          ? "Doctor activated successfully."
          : "Doctor deactivated successfully."
      );
    } catch (err) {
      setStatus(
        "Error: " +
        (err.reason ||
          err.message)
      );
    }
  };

  // =========================================================
  // ADMIN - CHANGE PHARMACY STATUS
  // =========================================================

  const handlePharmacyStatus = async (
    pharmacyAddress,
    active
  ) => {
    setStatus(
      active
        ? "Activating pharmacy..."
        : "Deactivating pharmacy..."
    );

    try {
      const tx =
        await contract.setPharmacyStatus(
          pharmacyAddress,
          active
        );

      await tx.wait();

      setStatus(
        active
          ? "Pharmacy activated successfully."
          : "Pharmacy deactivated successfully."
      );
    } catch (err) {
      setStatus(
        "Error: " +
        (err.reason ||
          err.message)
      );
    }
  };

  // =========================================================
  // SHARED HASH
  // =========================================================

  const buildDataHash = (fields) => {
    const canonical =
      JSON.stringify({
        patientName:
          fields.patientName
            .trim()
            .toLowerCase(),

        patientDOB:
          fields.patientDOB,

        disease:
          (fields.disease || "")
            .trim()
            .toLowerCase(),

        medicineSummary:
          fields.medicineSummary
            .trim(),

        dosage:
          fields.dosage
            .trim()
      });

    return ethers.keccak256(
      ethers.toUtf8Bytes(
        canonical
      )
    );
  };

  // =========================================================
  // DOCTOR - CREATE PRESCRIPTION
  // =========================================================

  const handleCreatePrescription =
    async (e) => {
      e.preventDefault();

      setRxStatus(
        "Submitting transaction..."
      );

      try {
        const cleanPatientAddr =
          ethers.getAddress(
            patientAddr
              .trim()
              .toLowerCase()
          );

        const dataHash =
          buildDataHash({
            patientName,
            patientDOB,
            disease,
            medicineSummary,
            dosage
          });

        const tx =
          await contract.createPrescription(
            cleanPatientAddr,
            medicineSummary,
            dataHash,
            Number(validityDays)
          );

        const receipt =
          await tx.wait();

        const event =
          receipt.logs
            .map((log) => {
              try {
                return contract.interface.parseLog(
                  log
                );
              } catch {
                return null;
              }
            })
            .find(
              (parsed) =>
                parsed &&
                parsed.name ===
                  "PrescriptionCreated"
            );

        const newId =
          event
            ? event.args.id.toString()
            : "?";

        setRxStatus(
          `Prescription #${newId} created successfully!`
        );

        setLastCreatedId(newId);

        loadDoctorHistory();

      } catch (err) {
        setRxStatus(
          "Error: " +
          (err.reason ||
            err.message)
        );
      }
    };

  // =========================================================
  // DOCTOR - LOAD HISTORY
  // =========================================================

  const loadDoctorHistory =
    async () => {
      if (!contract || !account)
        return;

      setDoctorHistoryStatus(
        "Loading..."
      );

      try {
        const ids =
          await contract.getDoctorPrescriptions(
            account
          );

        const items =
          await Promise.all(
            ids.map(
              (id) =>
                contract.prescriptions(id)
            )
          );

        setDoctorPrescriptions(
          items.reverse()
        );

        setDoctorHistoryStatus(
          items.length === 0
            ? "No prescriptions issued yet."
            : ""
        );

      } catch (err) {
        setDoctorHistoryStatus(
          "Error: " +
          (err.reason ||
            err.message)
        );
      }
    };

  // =========================================================
  // QR DOWNLOAD
  // =========================================================

  const downloadQRCode = () => {
    const svg =
      document.getElementById(
        "rx-qr-code"
      );

    if (!svg) return;

    const svgData =
      new XMLSerializer()
        .serializeToString(svg);

    const canvas =
      document.createElement(
        "canvas"
      );

    const ctx =
      canvas.getContext("2d");

    const img =
      new Image();

    img.onload = () => {
      canvas.width =
        img.width;

      canvas.height =
        img.height;

      ctx.fillStyle =
        "white";

      ctx.fillRect(
        0,
        0,
        canvas.width,
        canvas.height
      );

      ctx.drawImage(
        img,
        0,
        0
      );

      const pngUrl =
        canvas.toDataURL(
          "image/png"
        );

      const link =
        document.createElement(
          "a"
        );

      link.href =
        pngUrl;

      link.download =
        `prescription-${lastCreatedId}-qr.png`;

      link.click();
    };

    img.src =
      "data:image/svg+xml;base64," +
      btoa(svgData);
  };

  // =========================================================
  // PHARMACY - LOOKUP
  // =========================================================

  const handleLookup =
    async (e) => {
      e.preventDefault();

      setLookupStatus(
        "Looking up..."
      );

      setRxData(null);
      setValidity(null);
      setFulfillStatus("");

      try {
        const p =
          await contract.prescriptions(
            lookupId
          );

        const [
          isValid,
          reason
        ] =
          await contract.verifyPrescription(
            lookupId
          );

        setRxData(p);

        setValidity({
          isValid,
          reason
        });

        setLookupStatus("");

      } catch (err) {
        setLookupStatus(
          "Error: " +
          (err.reason ||
            err.message)
        );
      }
    };

  // =========================================================
  // PHARMACY - FULFILL
  // =========================================================

  const handleFulfill =
    async (e) => {
      e.preventDefault();

      setFulfillStatus(
        "Submitting transaction..."
      );

      try {
        const dataHash =
          buildDataHash({
            patientName:
              verifyName,

            patientDOB:
              verifyDOB,

            disease:
              verifyDisease,

            medicineSummary:
              rxData.medicineSummary,

            dosage:
              verifyDosage
          });

        const tx =
          await contract.fulfillPrescription(
            lookupId,
            dataHash
          );

        await tx.wait();

        setFulfillStatus(
          "Success! Prescription verified and marked as fulfilled."
        );

        const p =
          await contract.prescriptions(
            lookupId
          );

        const [
          isValid,
          reason
        ] =
          await contract.verifyPrescription(
            lookupId
          );

        setRxData(p);

        setValidity({
          isValid,
          reason
        });

      } catch (err) {
        setFulfillStatus(
          "Error: " +
          (err.reason ||
            err.message) +
          " — details may not match what the doctor recorded (possible tampering), or this prescription was already used."
        );
      }
    };

  // =========================================================
  // QR FILE UPLOAD
  // =========================================================

  const handleFileUpload =
    async (e) => {
      const file =
        e.target.files[0];

      if (!file) return;

      const html5QrCode =
        new Html5Qrcode(
          "qr-file-reader"
        );

      try {
        const decodedText =
          await html5QrCode.scanFile(
            file,
            false
          );

        setLookupId(
          decodedText
        );

        setScanning(false);

      } catch (err) {
        alert(
          "Could not read a QR code from that image. Try a clearer screenshot."
        );
      }
    };

  // =========================================================
  // PATIENT - REGISTER
  // =========================================================

  const handlePatientRegistration =
    async () => {
      setPatientRegistrationStatus(
        "Registering patient..."
      );

      try {
        const tx =
          await contract.registerPatient();

        await tx.wait();

        setPatientRegistered(true);

        setPatientRegistrationStatus(
          "Patient registered successfully."
        );

      } catch (err) {
        setPatientRegistrationStatus(
          "Error: " +
          (err.reason ||
            err.message)
        );
      }
    };

  // =========================================================
  // PATIENT - HISTORY
  // =========================================================

  const handleViewHistory =
    async (e) => {
      if (e) e.preventDefault();

      setHistoryStatus(
        "Loading..."
      );

      setMyPrescriptions([]);

      try {
        const ids =
          await contract.getPatientPrescriptions(
            account
          );

        const items =
          await Promise.all(
            ids.map(
              (id) =>
                contract.prescriptions(id)
            )
          );

        setMyPrescriptions(
          items.reverse()
        );

        setHistoryStatus(
          items.length === 0
            ? "No prescriptions found for this wallet."
            : ""
        );

      } catch (err) {
        setHistoryStatus(
          "Error: " +
          (err.reason ||
            err.message)
        );
      }
    };

  // =========================================================
  // FILTERED PATIENT HISTORY
  // =========================================================

  const filteredPatientPrescriptions =
    myPrescriptions.filter(
      (p) => {
        const idMatch =
          p.id
            .toString()
            .includes(
              historySearch
            );

        const medicineMatch =
          p.medicineSummary
            .toLowerCase()
            .includes(
              historySearch
                .toLowerCase()
            );

        const status =
          getDisplayStatus(p)
            .toLowerCase();

        const statusMatch =
          historyFilter === "all" ||
          status ===
            historyFilter;

        return (
          (idMatch ||
            medicineMatch) &&
          statusMatch
        );
      }
    );

  // =========================================================
  // FILTERED DOCTOR HISTORY
  // =========================================================

  const filteredDoctorPrescriptions =
    doctorPrescriptions.filter(
      (p) => {
        const search =
          doctorSearch
            .toLowerCase();

        const idMatch =
          p.id
            .toString()
            .includes(search);

        const medicineMatch =
          p.medicineSummary
            .toLowerCase()
            .includes(search);

        const patientMatch =
          p.patient
            .toLowerCase()
            .includes(search);

        const status =
          getDisplayStatus(p)
            .toLowerCase();

        const statusMatch =
          doctorFilter === "all" ||
          status ===
            doctorFilter;

        return (
          (idMatch ||
            medicineMatch ||
            patientMatch) &&
          statusMatch
        );
      }
    );

  // =========================================================
  // RENDER
  // =========================================================

  return (
    <div className="app-shell">

      <header className="app-header">

        <div className="brand-mark">
          ℞
        </div>

        <div>
          <h1 className="app-title">
            RxChain
          </h1>

          <p className="app-tagline">
            Prescription verification ledger
          </p>
        </div>

        {roleCheckStatus === "ok" && (
          <div
            className="wallet-pill"
            title={account}
          >
            <span className="wallet-dot"></span>

            <span className="wallet-address">
              {
                ROLE_INFO[
                  selectedRole
                ].label
              }
              {" · "}
              {shortAddr(account)}
            </span>
          </div>
        )}

      </header>

      {/* =====================================================
          ROLE SELECTION
      ===================================================== */}

      {!selectedRole && (
        <div className="empty-state">

          <h2>
            Who are you logging in as?
          </h2>

          <p>
            Select your role. You'll
            connect your wallet next,
            and only that role's tools
            will be shown.
          </p>

          <div className="role-grid">

            {Object.entries(
              ROLE_INFO
            ).map(
              ([key, info]) => (
                <button
                  key={key}
                  className="role-card"
                  onClick={() =>
                    loginAsRole(key)
                  }
                >
                  <span className="role-card-label">
                    {info.label}
                  </span>

                  <span className="role-card-desc">
                    {info.desc}
                  </span>
                </button>
              )
            )}

          </div>
        </div>
      )}

      {/* =====================================================
          CONNECTING
      ===================================================== */}

      {selectedRole &&
        roleCheckStatus ===
          "checking" && (
          <div className="empty-state">

            <h2>
              Connecting as{" "}
              {
                ROLE_INFO[
                  selectedRole
                ].label
              }
              …
            </h2>

            <p>
              Approve the connection
              request in MetaMask if
              prompted.
            </p>

          </div>
        )}

      {/* =====================================================
          WRONG WALLET
      ===================================================== */}

      {selectedRole &&
        roleCheckStatus ===
          "mismatch" && (
          <div className="empty-state">

            <h2>
              This wallet isn't
              registered as{" "}
              {
                ROLE_INFO[
                  selectedRole
                ].label
              }
            </h2>

            <p>
              Connected:{" "}
              <span
                className="mono"
              >
                {shortAddr(account)}
              </span>
            </p>

            <div
              className="actions-row"
              style={{
                justifyContent:
                  "center"
              }}
            >

              <button
                className="btn"
                onClick={retryLogin}
              >
                Try Again
              </button>

              <button
                className="btn btn-outline"
                onClick={switchRole}
              >
                Choose a Different Role
              </button>

            </div>

          </div>
        )}

      {/* =====================================================
          DASHBOARD
      ===================================================== */}

      {selectedRole &&
        roleCheckStatus ===
          "ok" && (
          <>

            <div
              className="actions-row dashboard-actions"
            >
              <button
                className="btn btn-outline"
                onClick={switchRole}
              >
                Switch Role
              </button>
            </div>

            {/* =================================================
                ADMIN
            ================================================= */}

            {selectedRole ===
              "admin" && (
              <>
                <section className="section">

                  <div className="section-head">

                    <span className="step-mark">
                      Admin
                    </span>

                    <h2>
                      Register Doctor /
                      Pharmacy
                    </h2>

                  </div>

                  <form
                    onSubmit={
                      handleRegister
                    }
                  >

                    <div className="field">

                      <label>
                        Role to register
                      </label>

                      <select
                        value={regRole}
                        onChange={(e) =>
                          setRegRole(
                            e.target.value
                          )
                        }
                      >

                        <option value="doctor">
                          Doctor
                        </option>

                        <option value="pharmacy">
                          Pharmacy
                        </option>

                      </select>

                    </div>

                    <div className="field">

                      <label>
                        Wallet Address
                      </label>

                      <input
                        value={addr}
                        onChange={(e) =>
                          setAddr(
                            e.target.value
                          )
                        }
                        placeholder="0x..."
                      />

                    </div>

                    <div className="field">

                      <label>
                        Name
                      </label>

                      <input
                        value={name}
                        onChange={(e) =>
                          setName(
                            e.target.value
                          )
                        }
                      />

                    </div>

                    <div className="field">

                      <label>
                        License Number
                      </label>

                      <input
                        value={license}
                        onChange={(e) =>
                          setLicense(
                            e.target.value
                          )
                        }
                      />

                    </div>

                    <button
                      className="btn"
                      type="submit"
                    >
                      Register
                    </button>

                  </form>

                  {status && (
                    <p
                      className={`status-line ${
                        status.startsWith(
                          "Error"
                        )
                          ? "status-error"
                          : status.includes(
                              "successfully"
                            )
                          ? "status-success"
                          : "status-pending"
                      }`}
                    >
                      {status}
                    </p>
                  )}

                </section>

                {/* ADMIN MANAGEMENT */}

                <section className="section">

                  <div className="section-head">

                    <span className="step-mark">
                      Manage
                    </span>

                    <h2>
                      Doctor / Pharmacy Status
                    </h2>

                  </div>

                  <p className="hint">
                    Enter a registered wallet
                    address to activate or
                    deactivate it.
                  </p>

                  <div className="field">

                    <label>
                      Doctor Wallet Address
                    </label>

                    <input
                      id="manage-doctor-address"
                      placeholder="0x..."
                    />

                  </div>

                  <div className="actions-row">

                    <button
                      className="btn btn-danger"
                      type="button"
                      onClick={() => {
                        const value =
                          document.getElementById(
                            "manage-doctor-address"
                          ).value;

                        handleDoctorStatus(
                          value,
                          false
                        );
                      }}
                    >
                      Deactivate Doctor
                    </button>

                    <button
                      className="btn btn-outline"
                      type="button"
                      onClick={() => {
                        const value =
                          document.getElementById(
                            "manage-doctor-address"
                          ).value;

                        handleDoctorStatus(
                          value,
                          true
                        );
                      }}
                    >
                      Activate Doctor
                    </button>

                  </div>

                  <div className="field">

                    <label>
                      Pharmacy Wallet Address
                    </label>

                    <input
                      id="manage-pharmacy-address"
                      placeholder="0x..."
                    />

                  </div>

                  <div className="actions-row">

                    <button
                      className="btn btn-danger"
                      type="button"
                      onClick={() => {
                        const value =
                          document.getElementById(
                            "manage-pharmacy-address"
                          ).value;

                        handlePharmacyStatus(
                          value,
                          false
                        );
                      }}
                    >
                      Deactivate Pharmacy
                    </button>

                    <button
                      className="btn btn-outline"
                      type="button"
                      onClick={() => {
                        const value =
                          document.getElementById(
                            "manage-pharmacy-address"
                          ).value;

                        handlePharmacyStatus(
                          value,
                          true
                        );
                      }}
                    >
                      Activate Pharmacy
                    </button>

                  </div>

                  {adminListStatus && (
                    <p className="hint">
                      {adminListStatus}
                    </p>
                  )}

                </section>
              </>
            )}

            {/* =================================================
                DOCTOR
            ================================================= */}

            {selectedRole ===
              "doctor" && (
              <>

                <section className="section">

                  <div className="section-head">

                    <span className="step-mark">
                      Doctor
                    </span>

                    <h2>
                      Issue Prescription
                    </h2>

                  </div>

                  <form
                    onSubmit={
                      handleCreatePrescription
                    }
                  >

                    <div className="field">

                      <label>
                        Patient Wallet Address
                      </label>

                      <input
                        value={patientAddr}
                        onChange={(e) =>
                          setPatientAddr(
                            e.target.value
                          )
                        }
                        placeholder="0x..."
                      />

                    </div>

                    <div className="row-2">

                      <div className="field">

                        <label>
                          Patient Name
                        </label>

                        <input
                          value={patientName}
                          onChange={(e) =>
                            setPatientName(
                              e.target.value
                            )
                          }
                        />

                      </div>

                      <div className="field">

                        <label>
                          Patient DOB
                        </label>

                        <input
                          type="date"
                          value={patientDOB}
                          onChange={(e) =>
                            setPatientDOB(
                              e.target.value
                            )
                          }
                        />

                      </div>

                    </div>

                    <div className="field">

                      <label>
                        Disease / Diagnosis
                      </label>

                      <input
                        value={disease}
                        onChange={(e) =>
                          setDisease(
                            e.target.value
                          )
                        }
                        placeholder="Enter diagnosis"
                      />

                      <small className="field-note">
                        This information is
                        included in the
                        verification hash and
                        is not stored directly
                        on-chain.
                      </small>

                    </div>

                    <div className="field">

                      <label>
                        Medicine Summary
                      </label>

                      <input
                        value={
                          medicineSummary
                        }
                        onChange={(e) =>
                          setMedicineSummary(
                            e.target.value
                          )
                        }
                        placeholder="Amoxicillin 500mg - 10 tablets"
                      />

                    </div>

                    <div className="field">

                      <label>
                        Dosage Instructions
                      </label>

                      <input
                        value={dosage}
                        onChange={(e) =>
                          setDosage(
                            e.target.value
                          )
                        }
                      />

                    </div>

                    <div className="field">

                      <label>
                        Validity (days)
                      </label>

                      <input
                        type="number"
                        min="1"
                        value={validityDays}
                        onChange={(e) =>
                          setValidityDays(
                            e.target.value
                          )
                        }
                      />

                    </div>

                    <button
                      className="btn"
                      type="submit"
                    >
                      Issue Prescription
                    </button>

                  </form>

                  {rxStatus && (
                    <p
                      className={`status-line ${
                        rxStatus.startsWith(
                          "Error"
                        )
                          ? "status-error"
                          : "status-success"
                      }`}
                    >
                      {rxStatus}
                    </p>
                  )}

                  {lastCreatedId && (
                    <div className="qr-block">

                      <p>
                        Scan this QR at the
                        pharmacy:
                      </p>

                      <QRCodeSVG
                        id="rx-qr-code"
                        value={lastCreatedId.toString()}
                        size={240}
                        includeMargin={true}
                      />

                      <p>
                        Encodes prescription
                        ID:{" "}
                        {lastCreatedId}
                      </p>

                      <button
                        className="btn btn-outline"
                        onClick={
                          downloadQRCode
                        }
                      >
                        Download QR as PNG
                      </button>

                    </div>
                  )}

                </section>

                {/* DOCTOR HISTORY */}

                <section className="section">

                  <div className="section-head">

                    <span className="step-mark">
                      History
                    </span>

                    <h2>
                      My Issued Prescriptions
                    </h2>

                  </div>

                  <button
                    className="btn"
                    onClick={
                      loadDoctorHistory
                    }
                  >
                    View Issued Prescriptions
                  </button>

                  {doctorHistoryStatus && (
                    <p className="status-line">
                      {doctorHistoryStatus}
                    </p>
                  )}

                  {doctorPrescriptions.length >
                    0 && (
                    <>

                      <div className="filter-bar">

                        <input
                          value={
                            doctorSearch
                          }
                          onChange={(e) =>
                            setDoctorSearch(
                              e.target.value
                            )
                          }
                          placeholder="Search ID, medicine or patient wallet..."
                        />

                        <select
                          value={
                            doctorFilter
                          }
                          onChange={(e) =>
                            setDoctorFilter(
                              e.target.value
                            )
                          }
                        >

                          <option value="all">
                            All
                          </option>

                          <option value="active">
                            Active
                          </option>

                          <option value="fulfilled">
                            Fulfilled
                          </option>

                          <option value="cancelled">
                            Cancelled
                          </option>

                          <option value="expired">
                            Expired
                          </option>

                        </select>

                      </div>

                      <div className="history-grid">

                        {filteredDoctorPrescriptions.map(
                          (p) => (
                            <div
                              className={`rx-card ${
                                isExpired(
                                  p.expiryDate
                                ) &&
                                Number(
                                  p.status
                                ) === 0
                                  ? "rx-card-expired"
                                  : ""
                              }`}
                              key={p.id.toString()}
                            >

                              <div className="rx-card-top">

                                <span className="rx-medicine">
                                  #{p.id.toString()}
                                  {" — "}
                                  {
                                    p.medicineSummary
                                  }
                                </span>

                                <span
                                  className={displayStampClass(
                                    p
                                  )}
                                >
                                  {getDisplayStatus(
                                    p
                                  )}
                                </span>

                              </div>

                              <p>
                                Patient:{" "}
                                {p.patient}
                              </p>

                              <p>
                                Issued:{" "}
                                {formatDate(
                                  p.issueDate
                                )}
                              </p>

                              <p>
                                Expires:{" "}
                                {formatDate(
                                  p.expiryDate
                                )}
                              </p>

                              {Number(
                                p.status
                              ) === 0 &&
                                isExpired(
                                  p.expiryDate
                                ) && (
                                  <div className="expiry-warning">
                                    ⚠ This prescription
                                    has expired.
                                  </div>
                                )}

                            </div>
                          )
                        )}

                      </div>

                    </>
                  )}

                </section>

              </>
            )}

            {/* =================================================
                PHARMACY
            ================================================= */}

            {selectedRole ===
              "pharmacy" && (
              <section className="section">

                <div className="section-head">

                  <span className="step-mark">
                    Pharmacy
                  </span>

                  <h2>
                    Verify &amp; Fulfill
                  </h2>

                </div>

                <form
                  onSubmit={handleLookup}
                >

                  <div className="field">

                    <label>
                      Prescription ID
                    </label>

                    <input
                      type="number"
                      value={lookupId}
                      onChange={(e) =>
                        setLookupId(
                          e.target.value
                        )
                      }
                      placeholder="e.g. 1"
                    />

                  </div>

                  <div className="actions-row">

                    <button
                      className="btn"
                      type="submit"
                    >
                      Look Up
                    </button>

                    <button
                      className="btn btn-outline"
                      type="button"
                      onClick={() =>
                        setScanning(
                          !scanning
                        )
                      }
                    >
                      {scanning
                        ? "Cancel Scan"
                        : "Scan QR Instead"}
                    </button>

                  </div>

                </form>

                {scanning && (
                  <div className="qr-block">

                    <div
                      id="qr-reader"
                      className="qr-reader-box"
                    ></div>

                    <p>
                      Or upload a QR code
                      image instead:
                    </p>

                    <input
                      type="file"
                      accept="image/*"
                      onChange={
                        handleFileUpload
                      }
                    />

                    <div
                      id="qr-file-reader"
                      className="qr-file-reader"
                    ></div>

                  </div>
                )}

                {lookupStatus && (
                  <p className="status-line">
                    {lookupStatus}
                  </p>
                )}

                {rxData && (
                  <div
                    className={`rx-card ${
                      isExpired(
                        rxData.expiryDate
                      ) &&
                      Number(
                        rxData.status
                      ) === 0
                        ? "rx-card-expired"
                        : ""
                    }`}
                  >

                    <div className="rx-card-top">

                      <span className="rx-medicine">
                        {rxData.medicineSummary}
                      </span>

                      <span
                        className={displayStampClass(
                          rxData
                        )}
                      >
                        {getDisplayStatus(
                          rxData
                        )}
                      </span>

                    </div>

                    <p>
                      Prescription ID:{" "}
                      {rxData.id.toString()}
                    </p>

                    <p>
                      Doctor:{" "}
                      {rxData.doctor}
                    </p>

                    <p>
                      Patient:{" "}
                      {rxData.patient}
                    </p>

                    <p>
                      Issued:{" "}
                      {formatDate(
                        rxData.issueDate
                      )}
                    </p>

                    <p>
                      Expires:{" "}
                      {formatDate(
                        rxData.expiryDate
                      )}
                    </p>

                    {Number(
                      rxData.status
                    ) === 0 &&
                      isExpired(
                        rxData.expiryDate
                      ) && (
                        <div className="expiry-warning">
                          ⚠ EXPIRED — This
                          prescription cannot
                          be dispensed.
                        </div>
                      )}

                    <p
                      className={
                        validity?.isValid
                          ? "verify-ok"
                          : "verify-bad"
                      }
                    >
                      {validity?.isValid
                        ? "✓ Valid — safe to dispense"
                        : `✕ Not valid: ${validity?.reason}`}
                    </p>

                    {validity?.isValid && (
                      <form
                        onSubmit={
                          handleFulfill
                        }
                        className="fulfill-form"
                      >

                        <p className="hint">
                          Re-enter the patient
                          details exactly as
                          recorded by the doctor:
                        </p>

                        <div className="row-2">

                          <div className="field">

                            <label>
                              Patient Name
                            </label>

                            <input
                              value={
                                verifyName
                              }
                              onChange={(e) =>
                                setVerifyName(
                                  e.target.value
                                )
                              }
                            />

                          </div>

                          <div className="field">

                            <label>
                              Patient DOB
                            </label>

                            <input
                              type="date"
                              value={
                                verifyDOB
                              }
                              onChange={(e) =>
                                setVerifyDOB(
                                  e.target.value
                                )
                              }
                            />

                          </div>

                        </div>

                        <div className="field">

                          <label>
                            Disease / Diagnosis
                          </label>

                          <input
                            value={
                              verifyDisease
                            }
                            onChange={(e) =>
                              setVerifyDisease(
                                e.target.value
                              )
                            }
                          />

                        </div>

                        <div className="field">

                          <label>
                            Dosage Instructions
                          </label>

                          <input
                            value={
                              verifyDosage
                            }
                            onChange={(e) =>
                              setVerifyDosage(
                                e.target.value
                              )
                            }
                          />

                        </div>

                        <button
                          className="btn"
                          type="submit"
                        >
                          Verify &amp; Fulfill
                        </button>

                      </form>
                    )}

                    {fulfillStatus && (
                      <p
                        className={`status-line ${
                          fulfillStatus.startsWith(
                            "Error"
                          )
                            ? "status-error"
                            : "status-success"
                        }`}
                      >
                        {fulfillStatus}
                      </p>
                    )}

                  </div>
                )}

              </section>
            )}

            {/* =================================================
                PATIENT
            ================================================= */}

            {selectedRole ===
              "patient" && (
              <section className="section">

                <div className="section-head">

                  <span className="step-mark">
                    Patient
                  </span>

                  <h2>
                    My Prescription History
                  </h2>

                </div>

                <p className="hint">
                  Shows prescriptions issued
                  to the currently connected
                  wallet.
                </p>

                {!patientRegistered && (
                  <div className="patient-register-box">

                    <p>
                      This wallet is not
                      registered as a patient
                      yet.
                    </p>

                    <button
                      className="btn"
                      onClick={
                        handlePatientRegistration
                      }
                    >
                      Register as Patient
                    </button>

                    {patientRegistrationStatus && (
                      <p className="status-line">
                        {
                          patientRegistrationStatus
                        }
                      </p>
                    )}

                  </div>
                )}

                <button
                  className="btn"
                  onClick={
                    handleViewHistory
                  }
                >
                  View My Prescriptions
                </button>

                {historyStatus && (
                  <p className="status-line">
                    {historyStatus}
                  </p>
                )}

                {myPrescriptions.length >
                  0 && (
                  <>

                    <div className="filter-bar">

                      <input
                        value={
                          historySearch
                        }
                        onChange={(e) =>
                          setHistorySearch(
                            e.target.value
                          )
                        }
                        placeholder="Search prescription ID or medicine..."
                      />

                      <select
                        value={
                          historyFilter
                        }
                        onChange={(e) =>
                          setHistoryFilter(
                            e.target.value
                          )
                        }
                      >

                        <option value="all">
                          All
                        </option>

                        <option value="active">
                          Active
                        </option>

                        <option value="fulfilled">
                          Fulfilled
                        </option>

                        <option value="cancelled">
                          Cancelled
                        </option>

                        <option value="expired">
                          Expired
                        </option>

                      </select>

                    </div>

                    <div className="history-grid">

                      {filteredPatientPrescriptions.map(
                        (p) => (
                          <div
                            className={`rx-card ${
                              isExpired(
                                p.expiryDate
                              ) &&
                              Number(
                                p.status
                              ) === 0
                                ? "rx-card-expired"
                                : ""
                            }`}
                            key={p.id.toString()}
                          >

                            <div className="rx-card-top">

                              <span className="rx-medicine">
                                #{p.id.toString()}
                                {" — "}
                                {
                                  p.medicineSummary
                                }
                              </span>

                              <span
                                className={displayStampClass(
                                  p
                                )}
                              >
                                {getDisplayStatus(
                                  p
                                )}
                              </span>

                            </div>

                            <p>
                              Doctor:{" "}
                              {p.doctor}
                            </p>

                            <p>
                              Issued:{" "}
                              {formatDate(
                                p.issueDate
                              )}
                            </p>

                            <p>
                              Expires:{" "}
                              {formatDate(
                                p.expiryDate
                              )}
                            </p>

                            {Number(
                              p.status
                            ) === 0 &&
                              isExpired(
                                p.expiryDate
                              ) && (
                                <div className="expiry-warning">
                                  ⚠ This prescription
                                  has expired.
                                </div>
                              )}

                          </div>
                        )
                      )}

                    </div>

                  </>
                )}

              </section>
            )}

            <footer className="app-footer">
              RxChain — blockchain-based
              prescription verification demo.
            </footer>

          </>
        )}

      {error && (
        <p className="status-line status-error">
          {error}
        </p>
      )}

    </div>
  );
}

export default App;