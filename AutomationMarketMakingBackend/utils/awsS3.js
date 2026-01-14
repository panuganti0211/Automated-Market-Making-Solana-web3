import { S3Client, PutObjectCommand, GetObjectCommand } from "@aws-sdk/client-s3";
import { getEncryptionKeyFromSecretsManager } from "./awsSecretsManager.js";
import { encryptSecretKey, decryptPrivateKey }
    from "../utils/encryption.js";
    import bs58 from "bs58";



const s3 = new S3Client({
  region: process.env.AWS_REGION,
});

// 📤 Upload encrypted wallet
export const uploadEncryptedWallet = async (address, encryptedData) => {
  const command = new PutObjectCommand({
    Bucket: process.env.AWS_BUCKET_NAME,
    Key: `wallets/${address}.enc`,
    Body: encryptedData,
    ContentType: "text/plain",
    ServerSideEncryption: "AES256",
  });

  await s3.send(command);
};

// 📥 (optional) download encrypted wallet
export const getEncryptedWallet = async (address) => {
  const command = new GetObjectCommand({
    Bucket: process.env.AWS_BUCKET_NAME ,
    Key: `wallets/${address}.enc`,
  });

  const response = await s3.send(command);
  // ✅ convert stream → string
  const encryptedData = await response.Body.transformToString();

  return encryptedData;
};


  export const getPrivateKeyFromWallet= async(walletAddress)=>{
            try {
                // const {walletAddress} = req.body
                console.log("walletAddress", walletAddress);
                
        // 🔐 Load encryption password from Secrets Manager
        const Password = await getEncryptionKeyFromSecretsManager();
        console.log("Password",Password);
        

        // 📥 Load encrypted wallet from S3
        const encryptedWallet = await getEncryptedWallet(walletAddress);
                console.log("encryptedWallet",encryptedWallet);


        // 🔓 Decrypt private key
        const decrypted = decryptPrivateKey(
            encryptedWallet,
            Password.toString()
        );
         console.log("decrypted",decrypted);


        const privateKeyBase58 = bs58.encode(decrypted);

        console.log(`✅ Loaded private key for wallet: ${walletAddress}`);
           return {
      privateKeyBase58,
      decrypted,
    };

    } catch (error) {
        console.error(`❌ Error reading wallet from S3: ${error.message}`);
        throw error;
    }
}
