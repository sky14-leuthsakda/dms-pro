import { Platform } from 'react-native';
import Constants from 'expo-constants';

 /**
  * Base API URL Configuration
- * - IP ປັດຈຸບັນຂອງ Mac ໃນວົງ Wi-Fi: 192.168.100.87
+ * - ດຶງ IP ຂອງເຄື່ອງ Mac ອັດຕະໂນມັດຈາກ Expo (ປ່ຽນ Wi-Fi / Hotspot ກໍໃຊ້ໄດ້ເລີຍ)
  */
 const getBaseUrl = () => {
   if (Platform.OS === 'web') {
     return 'http://localhost:8000/api/v1';
   }


  const hostUri = Constants.expoConfig?.hostUri;
  const hostIp = hostUri ? hostUri.split(':')[0] : '172.20.10.5';
  return `http://${hostIp}:8000/api/v1`;
 };

 export const API_BASE_URL = getBaseUrl();
