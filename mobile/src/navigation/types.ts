export type AuthStackParamList = {
  Landing: undefined;
  Welcome: undefined;
  Login: undefined;
  TwoFactor: { tempToken: string };
  ForgotPassword: undefined;
};

export type HomeStackParamList = {
  Dashboard: undefined;
  TemplateList: undefined;
  NotificationList: undefined;
  DocumentDetail: { id: number };
  SignPad: {
    requestId: number;
    documentTitle: string;
    requesterName?: string;
    message?: string;
  };
};

export type DocumentStackParamList = {
  DocumentList: undefined;
  DocumentDetail: { id: number };
};

export type SignatureStackParamList = {
  SignatureList: undefined;
  SignPad: {
    requestId: number;
    documentTitle: string;
    requesterName?: string;
    message?: string;
  };
};

export type AppTabParamList = {
  HomeTab: undefined;
  DocumentsTab: undefined;
  UploadTab: undefined;
  SignaturesTab: undefined;
  ProfileTab: undefined;
};

export type AppDrawerParamList = {
  MainTabs: undefined;
  Profile: undefined;
  PersonalSignatures: undefined;
  OrganizationStamps: undefined;
  Trash: undefined;
  AuditLogs: undefined;
};
