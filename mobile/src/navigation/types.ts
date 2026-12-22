export type AuthStackParamList = {
  Landing: undefined;
  Welcome: undefined;
  Login: undefined;
  TwoFactor: { tempToken: string };
  ForgotPassword: undefined;
};

export type AppTabParamList = {
  HomeTab: undefined;
  DocumentsTab: undefined;
  UploadTab: undefined;
  SignaturesTab: undefined;
  ProfileTab: undefined;
};

export type RootStackParamList = {
  MainTabs: undefined;
  TemplateList: undefined;
  NotificationList: undefined;
  DocumentDetail: { id: number };
  SignPad: {
    requestId: number;
    documentTitle: string;
    requesterName?: string;
    message?: string;
  };
  PersonalSignatures: undefined;
  OrganizationStamps: undefined;
  Trash: undefined;
  AuditLogs: undefined;
};
