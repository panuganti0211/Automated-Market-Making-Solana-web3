
import CryptoJS from "crypto-js";

// 🔐 Encrypt (single string)
export const encryptSecretKey = (privateKey, password) => {
  // const payloadToEncrypt = `${privateKey}&TimeStamp=${timestamp}`;

  return CryptoJS.AES.encrypt(
    JSON.stringify(privateKey),
    password
  ).toString();
};

// 🔓 Decrypt (single string)
export const decryptPrivateKey = (encryptedWallet,password) => {
  // console.log("encryptedWallet,password",encryptedWallet,password);
  


  const bytes = CryptoJS.AES.decrypt(encryptedWallet,password);
  // console.log("bytes",bytes);
  
  const text = bytes.toString(CryptoJS.enc.Utf8);
    // console.log("text",text);

 
  if (!text) {
    throw new Error("Decryption failed");
  }
 
  return Uint8Array.from(JSON.parse(text)) // array

  // return originalText;
};
