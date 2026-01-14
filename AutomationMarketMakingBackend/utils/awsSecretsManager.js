import {
  SecretsManagerClient,
  GetSecretValueCommand
} from "@aws-sdk/client-secrets-manager";


const client = new SecretsManagerClient({
  region: process.env.AWS_REGION ,
});


export const getEncryptionKeyFromSecretsManager = async () => {
  try {
    const command = new GetSecretValueCommand({
      SecretId: process.env.SECRETMANAGER
    });
    console.log("command",command);
    
    
    if(!command){
      throw new Error("Command not found");
    }
  
    const response = await client.send(command);
        console.log("response",response);

    if(!response){
      throw new Error("Response not found");
    }
    // console.log("response",response);
    
    const secretObj = JSON.parse(response.SecretString);
            console.log("secretObj",secretObj);

    if(!secretObj){
      throw new Error("Secret object not found");
    }
    // console.log("secretObj.wallet_password",secretObj.wallet_password);
    
    const Password = secretObj.wallet_password;
                console.log("Password",Password);

    if(!Password){
      throw new Error("Password not found");
    }
    // console.log("secretObj.wallet_password",secretObj.wallet_password);
    
    return Password;
  } catch (error) {
    console.error("❌ Error fetching encryption key from Secrets Manager:", error);
    throw new Error(`Failed to retrieve encryption key: ${error.message}`);
  }
};

