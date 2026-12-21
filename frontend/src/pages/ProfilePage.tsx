import React, { useState, useEffect } from 'react';
import {
  Container,
  Typography,
  Box,
  Paper,
  Tabs,
  Tab,
  TextField,
  Button,
  Grid,
  Alert,
  Divider,
  IconButton,
  InputAdornment,
  Card,
  CardContent,
  Stack,
} from '@mui/material';
import { Add, Delete, Edit, Visibility, VisibilityOff } from '@mui/icons-material';
import { useForm, Controller } from 'react-hook-form';
import * as yup from 'yup';
import { yupResolver } from '@hookform/resolvers/yup';
import { useAuth } from '../contexts/AuthContext';
import { authService } from '../services/authService';
import { addressService, CreateAddressData } from '../services/addressService';
import { Address } from '../types';
import { VALIDATION_RULES } from '../utils/constants';

interface TabPanelProps {
  children?: React.ReactNode;
  index: number;
  value: number;
}

const TabPanel: React.FC<TabPanelProps> = ({ children, value, index }) => (
  <div hidden={value !== index}>
    {value === index && <Box sx={{ py: 3 }}>{children}</Box>}
  </div>
);

const profileSchema = yup.object({
  first_name: yup.string().required('名を入力してください'),
  last_name: yup.string().required('姓を入力してください'),
  email: yup.string().email('有効なメールアドレスを入力してください').required('メールアドレスは必須です'),
  phone: yup.string().matches(VALIDATION_RULES.PHONE, '正しい電話番号を入力してください'),
});

const passwordSchema = yup.object({
  current_password: yup.string().required('現在のパスワードを入力してください'),
  new_password: yup.string().min(8, 'パスワードは8文字以上で入力してください').required('新しいパスワードは必須です'),
  new_password_confirmation: yup.string().oneOf([yup.ref('new_password')], 'パスワードが一致しません').required('パスワード確認は必須です'),
});

// 住所の各項目の最大文字数（DBの列が255文字までのため）
const ADDRESS_MAX_LENGTH = 255;
// 電話番号のルール（ハイフンありの形式に統一する）
const PHONE_PATTERN = /^0\d{1,4}-\d{1,4}-\d{4}$/;
// 全角の数字とハイフンを半角に変換する（郵便番号・電話番号用）
const toHalfWidth = (value: string) =>
  value
    .replace(/[０-９]/g, (char) => String.fromCharCode(char.charCodeAt(0) - 0xfee0))
    .replace(/[\uFF0D\u30FC\u2015\u2010\u2212\u2013\u2014\uFF70]/g, '-');
const addressSchema = yup.object({
  first_name: yup.string().trim().required('名を入力してください').max(VALIDATION_RULES.NAME_MAX_LENGTH, `名は${VALIDATION_RULES.NAME_MAX_LENGTH}文字以下で入力してください`),
  last_name: yup.string().trim().required('姓を入力してください').max(VALIDATION_RULES.NAME_MAX_LENGTH, `姓は${VALIDATION_RULES.NAME_MAX_LENGTH}文字以下で入力してください`),
  address_line_1: yup.string().trim().required('住所を入力してください').max(ADDRESS_MAX_LENGTH, `住所は${ADDRESS_MAX_LENGTH}文字以下で入力してください`),
  address_line_2: yup.string().trim().max(ADDRESS_MAX_LENGTH, `住所2は${ADDRESS_MAX_LENGTH}文字以下で入力してください`),
  city: yup.string().trim().required('市区町村を入力してください').max(ADDRESS_MAX_LENGTH, `市区町村は${ADDRESS_MAX_LENGTH}文字以下で入力してください`),
  state: yup.string().trim().required('都道府県を入力してください').max(ADDRESS_MAX_LENGTH, `都道府県は${ADDRESS_MAX_LENGTH}文字以下で入力してください`),
  postal_code: yup.string().trim().transform((value) => (typeof value === 'string' ? toHalfWidth(value) : value)).required('郵便番号を入力してください').matches(/^\d{3}-\d{4}$/, '郵便番号は「123-4567」の形式で入力してください'),
  country: yup.string().required('国を入力してください'),
  phone: yup.string().trim().transform((value) => (typeof value === 'string' ? toHalfWidth(value) : value)).required('電話番号を入力してください').matches(PHONE_PATTERN, '電話番号は「090-1234-5678」のようにハイフンを入れて入力してください'),
});

const ProfilePage: React.FC = () => {
  const { user, updateProfile } = useAuth();
  const [activeTab, setActiveTab] = useState(0);
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showAddressForm, setShowAddressForm] = useState(false);
  const [editingAddressId, setEditingAddressId] = useState<number | null>(null);
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const profileForm = useForm({
    resolver: yupResolver(profileSchema),
    defaultValues: {
      first_name: '',
      last_name: '',
      email: '',
      phone: '',
    },
  });

  const passwordForm = useForm({
    resolver: yupResolver(passwordSchema),
    defaultValues: {
      current_password: '',
      new_password: '',
      new_password_confirmation: '',
    },
  });

  const addressForm = useForm({
    resolver: yupResolver(addressSchema),
    defaultValues: {
      first_name: '',
      last_name: '',
      address_line_1: '',
      address_line_2: '',
      city: '',
      state: '',
      postal_code: '',
      country: '日本',
      phone: '',
    },
  });

  useEffect(() => {
    loadAddresses();

    // ユーザープロフィールデータを読み込んでフォームに反映
    if (user) {
      const nameParts = (user as any).name?.split(' ') || [];
      const firstName = nameParts.slice(1).join(' ') || user.first_name || '';
      const lastName = nameParts[0] || user.last_name || '';

      profileForm.reset({
        first_name: firstName,
        last_name: lastName,
        email: user.email,
        phone: user.phone || '',
      });
    }
  }, [user]);

  const loadAddresses = async () => {
    try {
      const data = await addressService.getAddresses();
      setAddresses(data);
    } catch (err: any) {
      // 404エラーは無視（エンドポイント未実装のため）
      if (err?.status !== 404) {
        console.error('住所の取得エラー:', err);
      }
    }
  };

  const handleProfileUpdate = async (data: any) => {
    try {
      setLoading(true);
      setError(null);
      setSuccess(null);
      await updateProfile(data);
      setSuccess('プロフィールを更新しました');
    } catch (err: any) {
      setError('プロフィールの更新に失敗しました');
    } finally {
      setLoading(false);
    }
  };

  const handlePasswordChange = async (data: any) => {
    try {
      setLoading(true);
      setError(null);
      setSuccess(null);
      await authService.changePassword({
        current_password: data.current_password,
        new_password: data.new_password,
        new_password_confirmation: data.new_password_confirmation,
      });
      setSuccess('パスワードを変更しました');
      passwordForm.reset();
    } catch (err: any) {
      setError(err.response?.data?.message || 'パスワードの変更に失敗しました');
    } finally {
      setLoading(false);
    }
  };

  const openNewAddressForm = () => {
    setEditingAddressId(null);
    addressForm.reset();
    setShowAddressForm(true);
  };

  const handleEditAddress = (address: Address) => {
    setEditingAddressId(address.id!);
    addressForm.reset({
      last_name: address.last_name,
      first_name: address.first_name,
      postal_code: address.postal_code,
      state: address.prefecture,
      city: address.city,
      address_line_1: address.address_line1,
      address_line_2: address.address_line2 || '',
      country: '日本',
      phone: address.phone || '',
    });
    setShowAddressForm(true);
  };

  // キャンセル・保存後：フォームを閉じて中身を空に戻す
  const closeAddressForm = () => {
    setShowAddressForm(false);
    setEditingAddressId(null);
    addressForm.reset();
  };

  const handleAddressSubmit = async (data: any) => {
    try {
      setLoading(true);
      setError(null);
      const addressData: CreateAddressData = {
        ...data,
        prefecture: data.state || data.prefecture,
        address_line1: data.address_line_1 || data.address_line1,
        address_line2: data.address_line_2 || data.address_line2,
        is_default: addresses.length === 0,
      };

      if (editingAddressId) {
        await addressService.updateAddress(editingAddressId, addressData);
        setSuccess('住所を更新しました');
      } else {
        await addressService.createAddress(addressData);
        setSuccess('住所を追加しました');
      }

      await loadAddresses();
      closeAddressForm();
    } catch (err: any) {
      setError(editingAddressId ? '住所の更新に失敗しました' : '住所の追加に失敗しました');
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteAddress = async (addressId: number) => {
    if (!window.confirm('この住所を削除してもよろしいですか？')) return;

    try {
      setLoading(true);
      await addressService.deleteAddress(addressId);
      await loadAddresses();
      setSuccess('住所を削除しました');
    } catch (err: any) {
      setError('住所の削除に失敗しました');
    } finally {
      setLoading(false);
    }
  };

  const handleSetDefault = async (addressId: number) => {
    try {
      setLoading(true);
      await addressService.setDefaultAddress(addressId);
      await loadAddresses();
      setSuccess('デフォルト住所を設定しました');
    } catch (err: any) {
      setError('デフォルト住所の設定に失敗しました');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Container maxWidth="lg">
      <Box sx={{ py: 4 }}>
        <Typography variant="h3" component="h1" gutterBottom sx={{ fontWeight: 600, mb: 4 }}>
          アカウント設定
        </Typography>

        {success && (
          <Alert severity="success" sx={{ mb: 3 }} onClose={() => setSuccess(null)}>
            {success}
          </Alert>
        )}

        {error && (
          <Alert severity="error" sx={{ mb: 3 }} onClose={() => setError(null)}>
            {error}
          </Alert>
        )}

        <Paper sx={{ width: '100%' }}>
          <Tabs value={activeTab} onChange={(_, val) => setActiveTab(val)} sx={{ borderBottom: 1, borderColor: 'divider' }}>
            <Tab label="プロフィール" />
            <Tab label="住所管理" />
            <Tab label="パスワード変更" />
          </Tabs>

          {/* プロフィールタブ */}
          <TabPanel value={activeTab} index={0}>
            <Box component="form" onSubmit={profileForm.handleSubmit(handleProfileUpdate)} sx={{ maxWidth: 600, mx: 'auto' }}>
              <Grid container spacing={3}>
                <Grid item xs={6}>
                  <Controller
                    name="last_name"
                    control={profileForm.control}
                    render={({ field }) => (
                      <TextField
                        {...field}
                        label="姓"
                        fullWidth
                        error={!!profileForm.formState.errors.last_name}
                        helperText={profileForm.formState.errors.last_name?.message}
                      />
                    )}
                  />
                </Grid>
                <Grid item xs={6}>
                  <Controller
                    name="first_name"
                    control={profileForm.control}
                    render={({ field }) => (
                      <TextField
                        {...field}
                        label="名"
                        fullWidth
                        error={!!profileForm.formState.errors.first_name}
                        helperText={profileForm.formState.errors.first_name?.message}
                      />
                    )}
                  />
                </Grid>
                <Grid item xs={12}>
                  <Controller
                    name="email"
                    control={profileForm.control}
                    render={({ field }) => (
                      <TextField
                        {...field}
                        label="メールアドレス"
                        type="email"
                        fullWidth
                        error={!!profileForm.formState.errors.email}
                        helperText={profileForm.formState.errors.email?.message}
                      />
                    )}
                  />
                </Grid>
                <Grid item xs={12}>
                  <Controller
                    name="phone"
                    control={profileForm.control}
                    render={({ field }) => (
                      <TextField
                        {...field}
                        label="電話番号"
                        fullWidth
                        error={!!profileForm.formState.errors.phone}
                        helperText={profileForm.formState.errors.phone?.message}
                      />
                    )}
                  />
                </Grid>
              </Grid>

              <Button
                type="submit"
                variant="contained"
                size="large"
                fullWidth
                disabled={loading}
                sx={{ mt: 3 }}
              >
                {loading ? '更新中...' : 'プロフィールを更新'}
              </Button>
            </Box>
          </TabPanel>

          {/* 住所タブ */}
          <TabPanel value={activeTab} index={1}>
            <Box sx={{ maxWidth: 800, mx: 'auto' }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
                <Typography variant="h6" sx={{ fontWeight: 600 }}>
                  保存された住所
                </Typography>
                <Button
                  variant="contained"
                  startIcon={<Add />}
                  onClick={openNewAddressForm}
                >
                  新しい住所を追加
                </Button>
              </Box>

              {showAddressForm && (
                <Card sx={{ mb: 3, bgcolor: 'grey.50' }}>
                  <CardContent>
                    <Typography variant="subtitle1" sx={{ mb: 2, fontWeight: 600 }}>
                      {editingAddressId ? '住所を編集' : '新しい住所'}
                    </Typography>
                    <Box component="form" onSubmit={addressForm.handleSubmit(handleAddressSubmit)}>
                      <Grid container spacing={2}>
                        <Grid item xs={6}>
                          <Controller
                            name="last_name"
                            control={addressForm.control}
                            render={({ field }) => (
                              <TextField
                                {...field}
                                label="姓"
                                fullWidth
                                size="small"
                                error={!!addressForm.formState.errors.last_name}
                                helperText={addressForm.formState.errors.last_name?.message}
                              />
                            )}
                          />
                        </Grid>
                        <Grid item xs={6}>
                          <Controller
                            name="first_name"
                            control={addressForm.control}
                            render={({ field }) => (
                              <TextField
                                {...field}
                                label="名"
                                fullWidth
                                size="small"
                                error={!!addressForm.formState.errors.first_name}
                                helperText={addressForm.formState.errors.first_name?.message}
                              />
                            )}
                          />
                        </Grid>
                        <Grid item xs={12}>
                          <Controller
                            name="postal_code"
                            control={addressForm.control}
                            render={({ field }) => (
                              <TextField
                                {...field}
                                label="郵便番号"
                                placeholder="123-4567"
                                fullWidth
                                size="small"
                                error={!!addressForm.formState.errors.postal_code}
                                helperText={addressForm.formState.errors.postal_code?.message || '例：123-4567'}
                              />
                            )}
                          />
                        </Grid>
                        <Grid item xs={6}>
                          <Controller
                            name="state"
                            control={addressForm.control}
                            render={({ field }) => (
                              <TextField
                                {...field}
                                label="都道府県"
                                fullWidth
                                size="small"
                                error={!!addressForm.formState.errors.state}
                                helperText={addressForm.formState.errors.state?.message}
                              />
                            )}
                          />
                        </Grid>
                        <Grid item xs={6}>
                          <Controller
                            name="city"
                            control={addressForm.control}
                            render={({ field }) => (
                              <TextField
                                {...field}
                                label="市区町村"
                                fullWidth
                                size="small"
                                error={!!addressForm.formState.errors.city}
                                helperText={addressForm.formState.errors.city?.message}
                              />
                            )}
                          />
                        </Grid>
                        <Grid item xs={12}>
                          <Controller
                            name="address_line_1"
                            control={addressForm.control}
                            render={({ field }) => (
                              <TextField
                                {...field}
                                label="住所1"
                                fullWidth
                                size="small"
                                error={!!addressForm.formState.errors.address_line_1}
                                helperText={addressForm.formState.errors.address_line_1?.message}
                              />
                            )}
                          />
                        </Grid>
                        <Grid item xs={12}>
                          <Controller
                            name="address_line_2"
                            control={addressForm.control}
                            render={({ field }) => (
                              <TextField
                                {...field}
                                label="住所2（建物名・部屋番号など）"
                                fullWidth
                                size="small"
                                error={!!addressForm.formState.errors.address_line_2}
                                helperText={addressForm.formState.errors.address_line_2?.message}
                              />
                            )}
                          />
                        </Grid>
                        <Grid item xs={12}>
                          <Controller
                            name="phone"
                            control={addressForm.control}
                            render={({ field }) => (
                              <TextField
                                {...field}
                                label="電話番号"
                                placeholder="090-1234-5678"
                                fullWidth
                                size="small"
                                error={!!addressForm.formState.errors.phone}
                                helperText={addressForm.formState.errors.phone?.message || '例：090-1234-5678'}
                              />
                            )}
                          />
                        </Grid>
                      </Grid>

                      <Box sx={{ display: 'flex', gap: 2, mt: 2 }}>
                        <Button variant="contained" type="submit" disabled={loading}>
                          {editingAddressId ? '更新' : '追加'}
                        </Button>
                        <Button variant="outlined" onClick={closeAddressForm}>
                          キャンセル
                        </Button>
                      </Box>
                    </Box>
                  </CardContent>
                </Card>
              )}

              <Stack spacing={2}>
                {addresses.map((address) => (
                  <Card key={address.id}>
                    <CardContent>
                      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start' }}>
                        <Box>
                          <Typography variant="body1" sx={{ fontWeight: 500 }}>
                            {address.last_name} {address.first_name}
                            {address.is_default && (
                              <Typography component="span" variant="caption" color="primary" sx={{ ml: 1, px: 1, py: 0.5, bgcolor: 'primary.50', borderRadius: 1 }}>
                                デフォルト
                              </Typography>
                            )}
                          </Typography>
                          <Typography variant="body2" color="text.secondary">
                            〒{address.postal_code}
                          </Typography>
                          <Typography variant="body2" color="text.secondary">
                            {address.prefecture} {address.city} {address.address_line1}
                            {address.address_line2 && ` ${address.address_line2}`}
                          </Typography>
                          {address.phone && (
                            <Typography variant="body2" color="text.secondary">
                              電話: {address.phone}
                            </Typography>
                          )}
                        </Box>
                        <Box>
                          {!address.is_default && (
                            <Button size="small" onClick={() => handleSetDefault(address.id!)}>
                              デフォルトに設定
                            </Button>
                          )}
                          <IconButton size="small" onClick={() => handleEditAddress(address)} aria-label="住所を編集">
                            <Edit />
                          </IconButton>
                          <IconButton size="small" onClick={() => handleDeleteAddress(address.id!)} color="error">
                            <Delete />
                          </IconButton>
                        </Box>
                      </Box>
                    </CardContent>
                  </Card>
                ))}

                {addresses.length === 0 && (
                  <Box sx={{ textAlign: 'center', py: 4 }}>
                    <Typography variant="body1" color="text.secondary">
                      保存された住所はありません
                    </Typography>
                  </Box>
                )}
              </Stack>
            </Box>
          </TabPanel>

          {/* パスワードタブ */}
          <TabPanel value={activeTab} index={2}>
            <Box component="form" onSubmit={passwordForm.handleSubmit(handlePasswordChange)} sx={{ maxWidth: 600, mx: 'auto' }}>
              <Grid container spacing={3}>
                <Grid item xs={12}>
                  <Controller
                    name="current_password"
                    control={passwordForm.control}
                    render={({ field }) => (
                      <TextField
                        {...field}
                        label="現在のパスワード"
                        type={showCurrentPassword ? 'text' : 'password'}
                        autoComplete="current-password"
                        fullWidth
                        error={!!passwordForm.formState.errors.current_password}
                        helperText={passwordForm.formState.errors.current_password?.message}
                        InputProps={{
                          endAdornment: (
                            <InputAdornment position="end">
                              <IconButton
                                onClick={() => setShowCurrentPassword(!showCurrentPassword)}
                                edge="end"
                                aria-label={showCurrentPassword ? '現在のパスワードを非表示にする' : '現在のパスワードを表示する'}
                              >
                                {showCurrentPassword ? <VisibilityOff /> : <Visibility />}
                              </IconButton>
                            </InputAdornment>
                          ),
                        }}
                      />
                    )}
                  />
                </Grid>
                <Grid item xs={12}>
                  <Controller
                    name="new_password"
                    control={passwordForm.control}
                    render={({ field }) => (
                      <TextField
                        {...field}
                        label="新しいパスワード"
                        type={showNewPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        fullWidth
                        error={!!passwordForm.formState.errors.new_password}
                        helperText={passwordForm.formState.errors.new_password?.message}
                        InputProps={{
                          endAdornment: (
                            <InputAdornment position="end">
                              <IconButton
                                onClick={() => setShowNewPassword(!showNewPassword)}
                                edge="end"
                                aria-label={showNewPassword ? '新しいパスワードを非表示にする' : '新しいパスワードを表示する'}
                              >
                                {showNewPassword ? <VisibilityOff /> : <Visibility />}
                              </IconButton>
                            </InputAdornment>
                          ),
                        }}
                      />
                    )}
                  />
                </Grid>
                <Grid item xs={12}>
                  <Controller
                    name="new_password_confirmation"
                    control={passwordForm.control}
                    render={({ field }) => (
                      <TextField
                        {...field}
                        label="新しいパスワード（確認）"
                        type={showConfirmPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        fullWidth
                        error={!!passwordForm.formState.errors.new_password_confirmation}
                        helperText={passwordForm.formState.errors.new_password_confirmation?.message}
                        InputProps={{
                          endAdornment: (
                            <InputAdornment position="end">
                              <IconButton
                                onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                                edge="end"
                                aria-label={showConfirmPassword ? '新しいパスワード（確認）を非表示にする' : '新しいパスワード（確認）を表示する'}
                              >
                                {showConfirmPassword ? <VisibilityOff /> : <Visibility />}
                              </IconButton>
                            </InputAdornment>
                          ),
                        }}
                      />
                    )}
                  />
                </Grid>
              </Grid>

              <Button
                type="submit"
                variant="contained"
                size="large"
                fullWidth
                disabled={loading}
                sx={{ mt: 3 }}
              >
                {loading ? '変更中...' : 'パスワードを変更'}
              </Button>
            </Box>
          </TabPanel>
        </Paper>
      </Box>
    </Container>
  );
};

export default ProfilePage;