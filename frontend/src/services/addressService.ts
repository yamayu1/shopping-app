import { apiClient } from './api';
import { Address, CreateAddressData } from '../types';

export type { CreateAddressData } from '../types';

const toAddress = (data: any): Address => {
  const nameParts = (data.name || '').split(' ');

  return {
    id: data.id,
    last_name: nameParts[0] || '',
    first_name: nameParts.slice(1).join(' '),
    postal_code: data.postal_code,
    prefecture: data.state || '',
    city: data.city,
    address_line1: data.address_line_1,
    address_line2: data.address_line_2 || '',
    phone: data.phone,
    is_default: data.is_default,
  };
};

const toApiData = (addressData: CreateAddressData) => ({
  name: `${addressData.last_name} ${addressData.first_name}`,
  postal_code: addressData.postal_code,
  state: addressData.prefecture,
  city: addressData.city,
  address_line_1: addressData.address_line1,
  address_line_2: addressData.address_line2,
  phone: addressData.phone,
  is_default: addressData.is_default,
});

export const addressService = {
  getAddresses: async (): Promise<Address[]> => {
    const { data } = await apiClient.get<any>('/addresses');
    const addresses = data?.addresses || [];
    return addresses.map(toAddress);
  },

  getAddressById: async (addressId: number): Promise<Address> => {
    const { data } = await apiClient.get<any>(`/addresses/${addressId}`);
    return toAddress(data?.address);
  },

  createAddress: async (addressData: CreateAddressData): Promise<Address> => {
    const { data } = await apiClient.post<any>('/addresses', toApiData(addressData));
    return toAddress(data?.address);
  },

  updateAddress: async (addressId: number, addressData: CreateAddressData): Promise<Address> => {
    const res = await apiClient.put<any>(`/addresses/${addressId}`, toApiData(addressData));
    return toAddress(res.data?.address);
  },

  deleteAddress: async (addressId: number): Promise<void> => {
    await apiClient.delete(`/addresses/${addressId}`);
  },

  setDefaultAddress: async (addressId: number): Promise<Address> => {
    const res = await apiClient.put<any>(`/addresses/${addressId}/set_default`);
    return toAddress(res.data?.address);
  },

  getDefaultShippingAddress: async (): Promise<Address | null> => {
    const addresses = await addressService.getAddresses();
    return addresses.find(addr => addr.type === 'shipping' && addr.is_default) || null;
  },

  getDefaultBillingAddress: async (): Promise<Address | null> => {
    const addresses = await addressService.getAddresses();
    return addresses.find(addr => addr.type === 'billing' && addr.is_default) || null;
  },
};