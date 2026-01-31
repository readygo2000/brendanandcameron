import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";

export interface DeviceOption {
  id: string;
  option_type: string;
  value: string;
  sort_order: number;
}

export function useDeviceOptions() {
  const [locations, setLocations] = useState<DeviceOption[]>([]);
  const [deviceTypes, setDeviceTypes] = useState<DeviceOption[]>([]);
  const [smartSystems, setSmartSystems] = useState<DeviceOption[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchOptions = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('device_options')
      .select('*')
      .order('sort_order', { ascending: true });

    if (error) {
      console.error('Error fetching device options:', error);
      setLoading(false);
      return;
    }

    const options = data || [];
    setLocations(options.filter(o => o.option_type === 'location'));
    setDeviceTypes(options.filter(o => o.option_type === 'device_type'));
    setSmartSystems(options.filter(o => o.option_type === 'smart_system'));
    setLoading(false);
  }, []);

  useEffect(() => {
    fetchOptions();
  }, [fetchOptions]);

  const addOption = async (optionType: string, value: string) => {
    const maxSortOrder = Math.max(
      0,
      ...(optionType === 'location' ? locations : optionType === 'device_type' ? deviceTypes : smartSystems)
        .map(o => o.sort_order)
    );

    const { error } = await supabase
      .from('device_options')
      .insert({
        option_type: optionType,
        value,
        sort_order: maxSortOrder + 1,
      });

    if (error) {
      throw error;
    }
    await fetchOptions();
  };

  const updateOption = async (id: string, value: string) => {
    const { error } = await supabase
      .from('device_options')
      .update({ value })
      .eq('id', id);

    if (error) {
      throw error;
    }
    await fetchOptions();
  };

  const deleteOption = async (id: string) => {
    const { error } = await supabase
      .from('device_options')
      .delete()
      .eq('id', id);

    if (error) {
      throw error;
    }
    await fetchOptions();
  };

  return {
    locations,
    deviceTypes,
    smartSystems,
    loading,
    refetch: fetchOptions,
    addOption,
    updateOption,
    deleteOption,
  };
}
